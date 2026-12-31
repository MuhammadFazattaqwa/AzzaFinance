import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace} from './src/features/workspace';const root=createRoot(document.getElementById('root'));window.draw=()=>root.render(<Workspace state={window.fixture} path="distribution" role="owner" query={{status:'all'}} filter={{from:window.day,to:window.day}} actualCash={0}/>);window.draw();`,
        resolveDir: process.cwd(),
        loader: "tsx",
      },
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      jsx: "automatic",
      define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
      plugins: [
        {
          name: "router",
          setup(b) {
            b.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "isolated",
            }));
            b.onLoad({ filter: /.*/, namespace: "isolated" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.draw?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (c: Record<string, unknown>) => {
    const r = execute(state, { date: today(), key: randomUUID(), ...c }, actor);
    state = r.state;
    return r.sourceId;
  };
  const p = post({
      type: "product",
      name: "Tahu Bakso",
      unit: "Biji",
      price: 2200,
    }),
    o = post({ type: "outlet", name: "PAK FAIZIN", prices: {} }),
    lot = post({
      type: "openingStock",
      productId: p,
      qty: 20,
      value: 20000,
      estimated: false,
      expiresOn: today(),
      reason: "Stok uji",
    });
  post({
    type: "delivery",
    outletId: o,
    lines: [{ lotId: lot, qty: 20, price: 2200 }],
  });
  const p2 = post({
      type: "product",
      name: "Tahu Cabai",
      unit: "Biji",
      price: 4500,
    }),
    lot2 = post({
      type: "openingStock",
      productId: p2,
      qty: 8,
      value: 8000,
      estimated: false,
      expiresOn: today(),
      reason: "Stok uji",
    });
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/delivery-correction-preview", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const r = execute(state, route.request().postDataJSON(), actor);
      state = r.state;
      await page.evaluate((s) => Object.assign(window, { fixture: s }), state);
      await route.fulfill({
        json: { sourceId: r.sourceId, revision: state.revision },
      });
    } catch (e) {
      await route.fulfill({
        status: 422,
        json: { error: e instanceof Error ? e.message : "Gagal" },
      });
    }
  });
  await page.goto("/delivery-correction-preview");
  await page.evaluate((f) => Object.assign(window, f), {
    fixture: state,
    day: today(),
  });
  await page.addScriptTag({ content: script });
  return {
    lot,
    lot2,
    get state() {
      return state;
    },
  };
}
for (const width of [1280, 390])
  test(`edits a dispatched product and quantity with stock restored at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page);
    await page
      .getByRole("button", { name: "Ubah pengiriman", exact: true })
      .click();
    const d = page.getByRole("dialog");
    await expect(
      d.getByLabel("Tanggal pengiriman", { exact: true }),
    ).toHaveAttribute("readonly", "");
    await expect(d.getByLabel("Lapak tujuan", { exact: true })).toBeDisabled();
    // The dispatched lot still appears even though the warehouse has zero ready units.
    await expect(d.getByLabel("Produk", { exact: true })).toHaveValue(
      f.state.lots[0].productId,
    );
    await d
      .getByLabel("Produk", { exact: true })
      .selectOption(f.state.lots[1].productId);
    await expect(d.getByLabel("Harga setoran per unit (Rp)")).toHaveValue(
      "4500",
    );
    await d.getByLabel("Jumlah unit jual", { exact: true }).fill("5");
    await d.getByRole("button", { name: "Cek ulang", exact: true }).click();
    await d.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      d.getByRole("heading", { name: "Pencatatan berhasil", exact: true }),
    ).toBeVisible();
    await d.getByRole("button", { name: "Selesai", exact: true }).click();
    await expect(d).toHaveCount(0);
    expect(f.state.lots.map((l) => l.ready)).toEqual([20, 3]);
    expect(f.state.deliveries[0].lines[0]).toMatchObject({
      lotId: f.lot2,
      qty: 5,
      price: 4500,
    });
    expect(f.state.ledger).toEqual([]);
    expect(f.state.sales).toEqual([]);
    await expect(page.locator(".item-lines")).toContainText("Tahu Cabai: 5");
    await page
      .getByRole("button", { name: "Ubah pengiriman", exact: true })
      .click();
    await expect(d.getByLabel("Jumlah unit jual", { exact: true })).toHaveValue(
      "5",
    );
    await d.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(d).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
