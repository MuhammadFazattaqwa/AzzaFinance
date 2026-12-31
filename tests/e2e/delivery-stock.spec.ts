import { test, expect, type Page } from "@playwright/test";
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";

let editorScript: string;
test.use({ screenshot: "off" });
test.beforeAll(() => {
  editorScript = buildSync({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import * as Dialog from '@radix-ui/react-dialog';import {CommandEditor} from './src/components/forms/command-form';createRoot(document.getElementById('root')).render(<Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content" aria-describedby="command-description"><CommandEditor kind={window.deliveryKind || 'delivery'} state={window.deliveryFixture} initial={window.deliveryInitial || {}} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>);`,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
  }).outputFiles[0].text;
});
async function mount(
  page: Page,
  mode: "empty" | "stock" | "expired" | "legacy" | "draft",
) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>) => {
    const result = execute(
      state,
      { date: today(), key: randomUUID(), ...command },
      actor,
    );
    state = result.state;
    return result.sourceId;
  };
  const product = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  post({
    type: "outlet",
    name: "PAK AS AD",
    contact: "",
    schedule: "",
    prices: { [product]: 2100 },
  });
  if (mode !== "empty")
    post({
      type: "openingStock",
      date: addDays(today(), -2),
      productId: product,
      qty: 10,
      value: 10000,
      expiresOn: mode === "expired" ? addDays(today(), -1) : today(),
      estimated: false,
      reason: "Persediaan uji terisolasi",
    });
  if (mode === "legacy") state.products[0].unit = "1";
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/delivery-stock-preview", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const result = execute(state, route.request().postDataJSON(), actor);
      state = result.state;
      await route.fulfill({
        json: { sourceId: result.sourceId, revision: state.revision },
      });
    } catch (error) {
      await route.fulfill({
        status: 422,
        json: { error: error instanceof Error ? error.message : "Gagal" },
      });
    }
  });
  await page.goto("/delivery-stock-preview");
  await page.evaluate((fixture) => Object.assign(window, fixture), {
    deliveryFixture: state,
    deliveryKind: mode === "legacy" ? "product" : "delivery",
    deliveryInitial:
      mode === "legacy"
        ? state.products[0]
        : mode === "draft"
          ? {
              draftId: randomUUID(),
              lines: [{ lotId: state.lots[0].id, qty: 3, price: "" }],
            }
          : {},
  });
  await page.addScriptTag({ content: editorScript });
  await expect(page.getByRole("dialog")).toBeVisible();
  return {
    post,
    get state() {
      return state;
    },
  };
}
test("empty product stock explains setup instead of showing an empty product selector", async ({
  page,
}) => {
  const fixture = await mount(page, "empty");
  await expect(
    page.getByRole("heading", { name: "Belum ada stok produk siap kirim" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Buka produksi" }),
  ).toHaveAttribute("href", "/production");
  await expect(page.getByLabel("Produk", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cek ulang" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Simpan draf" })).toHaveCount(
    0,
  );
  for (const width of [1280, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("link", { name: "Buka produksi" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(fixture.state.lots).toEqual([]);
  expect(fixture.state.ledger).toEqual([]);
});
test("a partial legacy draft keeps a blank price when stock selection is grouped by product", async ({
  page,
}) => {
  const f = await mount(page, "draft");
  await expect(page.getByLabel("Produk", { exact: true })).toHaveValue(
    f.state.products[0].id,
  );
  await expect(
    page.getByLabel("Jumlah unit jual", { exact: true }),
  ).toHaveValue("3");
  await expect(
    page.getByLabel("Harga setoran per unit (Rp)", { exact: true }),
  ).toHaveValue("");
});
test("recorded stock can be selected and shipped with the outlet price", async ({
  page,
}) => {
  const fixture = await mount(page, "stock");
  await page
    .getByLabel("Produk", { exact: true })
    .selectOption(fixture.state.lots[0].productId);
  await expect(page.getByLabel("Harga setoran per unit (Rp)")).toHaveValue(
    "2100",
  );
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Cek ulang" }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(fixture.state.deliveries).toHaveLength(1);
  expect(fixture.state.deliveries[0].lines[0]).toMatchObject({
    qty: 3,
    price: 2100,
  });
  expect(fixture.state.lots[0].ready).toBe(7);
  expect(fixture.state.ledger).toEqual([]);
  expect(fixture.state.sales).toEqual([]);
});
test("stock past its selling date gives a clear explanation and cannot be shipped", async ({
  page,
}) => {
  const fixture = await mount(page, "expired");
  await expect(
    page.getByRole("heading", {
      name: "Tidak ada stok layak jual pada tanggal ini",
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Cek ulang" })).toBeDisabled();
  expect(fixture.state.lots[0].ready).toBe(10);
  expect(fixture.state.deliveries).toEqual([]);
});

test("a 12-versus-10 shortage is explained inline and corrected delivery saves", async ({
  page,
}) => {
  const fixture = await mount(page, "stock");
  await page
    .getByLabel("Produk", { exact: true })
    .selectOption(fixture.state.lots[0].productId);
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("12");
  await expect(
    page.getByLabel("Jumlah unit jual", { exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByText(/diminta 12 Biji, stok siap 10 Biji/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("alert")).toBeInViewport();
  expect(fixture.state.deliveries).toEqual([]);
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("10");
  await expect(
    page.getByLabel("Jumlah unit jual", { exact: true }),
  ).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(fixture.state.lots[0].ready).toBe(0);
  expect(fixture.state.deliveries).toHaveLength(1);
});

test("repeated product rows show combined demand before saving", async ({
  page,
}) => {
  const fixture = await mount(page, "stock"),
    lot = fixture.state.lots[0].productId;
  await page.getByLabel("Produk", { exact: true }).selectOption(lot);
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("6");
  await page.getByRole("button", { name: "Tambah baris", exact: true }).click();
  await page.getByLabel("Produk", { exact: true }).nth(1).selectOption(lot);
  await page.getByLabel("Jumlah unit jual", { exact: true }).nth(1).fill("5");
  await expect(
    page.getByText(/diminta 11 Biji, stok siap 10 Biji/),
  ).toHaveCount(2);
  await page.getByLabel("Jumlah unit jual", { exact: true }).nth(1).fill("4");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(fixture.state.lots[0].ready).toBe(0);
});

test("a server stock change displays its error even when scrolled to the bottom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const fixture = await mount(page, "stock"),
    lot = fixture.state.lots[0].productId;
  for (let i = 0; i < 4; i++) {
    if (i > 0)
      await page
        .getByRole("button", { name: "Tambah baris", exact: true })
        .click();
    await page.getByLabel("Produk", { exact: true }).nth(i).selectOption(lot);
    await page
      .getByLabel("Jumlah unit jual", { exact: true })
      .nth(i)
      .fill(i === 3 ? "7" : "1");
  }
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  fixture.post({
    type: "delivery",
    outletId: fixture.state.outlets[0].id,
    lines: [{ lotId: fixture.state.lots[0].id, qty: 3, price: 2200 }],
    note: "Pengiriman lain",
  });
  await page.locator(".dialog-body").evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("stok siap 7 Biji");
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("alert")).toBeInViewport();
  expect(fixture.state.deliveries).toHaveLength(1);
  await page.getByLabel("Jumlah unit jual", { exact: true }).nth(3).fill("4");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(fixture.state.deliveries).toHaveLength(2);
  expect(fixture.state.lots[0].ready).toBe(0);
});

test("the legacy unit 1 can be corrected to Biji after stock exists", async ({
  page,
}) => {
  const fixture = await mount(page, "legacy"),
    before = structuredClone(fixture.state.lots);
  await page.getByLabel("Nama produk", { exact: true }).fill("Martabak");
  await page.getByLabel("Satuan jual", { exact: true }).fill("Biji");
  await page
    .getByLabel("Harga setoran default (Rp)", { exact: true })
    .fill("2500");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(fixture.state.products[0]).toMatchObject({
    name: "Martabak",
    unit: "Biji",
    price: 2500,
  });
  expect(fixture.state.lots).toEqual(before);
  expect(
    fixture.state.operations.at(-1)?.productUnitCorrection?.previousUnit,
  ).toBe("1");
});
