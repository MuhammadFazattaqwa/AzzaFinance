import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { productStock } from "../../src/lib/domain/product-stock";
import { legacyReturnRecoveryInput } from "../../src/features/settlements/legacy-returns";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import * as Dialog from '@radix-ui/react-dialog';import {CommandEditor} from './src/components/forms/command-form';const root=createRoot(document.getElementById('root'));window.drawReturns=()=>{const f=window.returnsFixture;root.render(<Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content" aria-describedby="command-description"><CommandEditor key={f.step} state={f.state} kind={f.kind} initial={f.initial} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>)};window.drawReturns();`,
        resolveDir: process.cwd(),
        loader: "tsx",
      },
      bundle: true,
      write: false,
      platform: "browser",
      format: "iife",
      jsx: "automatic",
      define: { "process.env": "{}", "process.env.NODE_ENV": '"development"' },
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
  const post = (command: Record<string, unknown>) => {
    const r = execute(
      state,
      { date: today(), key: randomUUID(), ...command },
      actor,
    );
    state = r.state;
    return r.sourceId;
  };
  const yesterday = addDays(today(), -1),
    b = post({
      type: "product",
      date: yesterday,
      name: "Tahu Bakso",
      unit: "Biji",
      price: 2200,
    }),
    c = post({
      type: "product",
      date: yesterday,
      name: "Tahu Cabai",
      unit: "Biji",
      price: 4500,
    }),
    outlet = post({
      type: "outlet",
      date: yesterday,
      name: "PAK AS AD",
      prices: {},
    });
  const oldB = post({
      type: "openingStock",
      date: yesterday,
      productId: b,
      qty: 10,
      value: 10000,
      estimated: false,
      expiresOn: yesterday,
      reason: "Stok uji",
    }),
    oldC = post({
      type: "openingStock",
      date: yesterday,
      productId: c,
      qty: 20,
      value: 20000,
      estimated: false,
      expiresOn: yesterday,
      reason: "Stok uji",
    });
  const delivery = post({
    type: "delivery",
    date: yesterday,
    outletId: outlet,
    lines: [
      { lotId: oldB, qty: 10, price: 2200 },
      { lotId: oldC, qty: 20, price: 4500 },
    ],
  });
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/returns-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const r = execute(state, route.request().postDataJSON(), actor);
      state = r.state;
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
  await page.goto("/returns-preview");
  const show = async (
    step: number,
    kind: string,
    initial: Record<string, unknown> = {},
  ) => {
    await page.evaluate((f) => Object.assign(window, { returnsFixture: f }), {
      state,
      step,
      kind,
      initial,
    });
    if (step === 1) await page.addScriptTag({ content: script });
    else
      await page.evaluate(() =>
        (window as unknown as { drawReturns: () => void }).drawReturns(),
      );
  };
  await show(1, "reconcile", {
    deliveryId: delivery,
    salesDate: yesterday,
    receiptDate: today(),
  });
  return {
    get state() {
      return state;
    },
    b,
    c,
    oldB,
    oldC,
    outlet,
    post,
    show,
  };
}
async function save(page: Page) {
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil", exact: true }),
  ).toBeVisible();
}
async function recordReturns(page: Page) {
  for (const [name, qty] of [
    ["Tahu Bakso", 4],
    ["Tahu Cabai", 2],
  ] as const) {
    const item = page.locator(".reconciliation-item").filter({ hasText: name });
    await item.getByLabel("Retur layak", { exact: true }).fill(String(qty));
    await item
      .getByRole("checkbox", { name: /Laporan barang lengkap/ })
      .check();
    await expect(
      item.getByLabel("Retur layak dipakai sampai", { exact: true }),
    ).toHaveCount(0);
    await expect(
      item.getByRole("checkbox", {
        name: "Retur sudah diperiksa dan layak dijual kembali",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(item).toContainText("retur otomatis menjadi stok siap");
  }
  await save(page);
}
test("clearing a return quantity does not create returned stock or require any deadline", async ({
  page,
}) => {
  const f = await mount(page),
    bakso = page
      .locator(".reconciliation-item")
      .filter({ hasText: "Tahu Bakso" }),
    cabai = page
      .locator(".reconciliation-item")
      .filter({ hasText: "Tahu Cabai" });
  await bakso.getByLabel("Retur layak", { exact: true }).fill("4");
  await bakso.getByRole("checkbox", { name: /Laporan barang lengkap/ }).check();
  await bakso.getByLabel("Retur layak", { exact: true }).fill("0");
  await cabai.getByRole("checkbox", { name: /Laporan barang lengkap/ }).check();
  await expect(
    bakso.getByLabel("Retur layak dipakai sampai", { exact: true }),
  ).toHaveCount(0);
  await save(page);
  expect(f.state.reconciliations[0].lines[0].returned).toBe(0);
  expect(f.state.reconciliations[0].lines[0].returnedExpiresOn).toBeUndefined();
  expect(f.state.lots[0].ready).toBe(0);
});
for (const width of [1280, 390])
  test(`automatic next-day returns reduce production targets for every variant at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page);
    await recordReturns(page);
    expect(productStock(f.state, f.b, today()).available).toBe(4);
    expect(productStock(f.state, f.c, today()).available).toBe(2);
    expect(f.state.lots[0].expiresOn).toBe(addDays(today(), -1));
    await f.show(2, "production");
    await page.getByLabel("Produk hasil", { exact: true }).selectOption(f.b);
    await page
      .getByLabel("Target stok siap (unit jual)", { exact: true })
      .fill("300");
    await page
      .getByRole("button", { name: "Tambah baris", exact: true })
      .click();
    await page
      .getByLabel("Produk hasil", { exact: true })
      .nth(1)
      .selectOption(f.c);
    await page
      .getByLabel("Target stok siap (unit jual)", { exact: true })
      .nth(1)
      .fill("80");
    const preview = page.getByRole("region", { name: "Perhitungan produksi" });
    await expect(preview.locator("article").nth(0)).toContainText("296");
    await expect(preview.locator("article").nth(1)).toContainText("78");
    await expect(preview.locator("article").nth(0)).toContainText(
      "4 retur + 0 stok lain + 296 produksi baru = 300 stok siap.",
    );
    await expect(
      page.getByLabel("Target stok siap (unit jual)", { exact: true }).nth(0),
    ).toHaveValue("300");
    expect(f.state.reconciliations[0].returnPolicy).toBe("next_day");
    await save(page);
    expect(f.state.lots.slice(2).map((l) => l.qty)).toEqual([296, 78]);
    expect(productStock(f.state, f.b, today()).available).toBe(300);
    expect(productStock(f.state, f.c, today()).available).toBe(80);
    await f.show(3, "delivery", { outletId: f.outlet });
    await expect(
      page
        .getByLabel("Produk", { exact: true })
        .locator("option")
        .filter({ hasText: /^Tahu Bakso/ }),
    ).toHaveCount(1);
    await expect(
      page
        .getByLabel("Produk", { exact: true })
        .locator("option")
        .filter({ hasText: /^Tahu Bakso/ }),
    ).toContainText("300 Biji siap");
    await page.getByLabel("Produk", { exact: true }).selectOption(f.b);
    await page.getByLabel("Jumlah unit jual", { exact: true }).fill("300");
    await save(page);
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(0);
    expect(productStock(f.state, f.b, today()).available).toBe(0);
    expect(f.state.deliveries.at(-1)!.lines.map((l) => l.qty)).toEqual([
      4, 296,
    ]);
    expect(f.state.ledger).toHaveLength(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("a changed return balance rejects a stale production preview, then recomputes after refresh", async ({
  page,
}) => {
  const f = await mount(page);
  await recordReturns(page);
  await f.show(2, "production");
  await page.getByLabel("Produk hasil", { exact: true }).selectOption(f.b);
  await page
    .getByLabel("Target stok siap (unit jual)", { exact: true })
    .fill("300");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  f.post({
    type: "delivery",
    outletId: f.outlet,
    lines: [{ lotId: f.oldB, qty: 1, price: 2200 }],
  });
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Stok siap berubah");
  expect(f.state.batches).toHaveLength(0);
  await f.show(3, "production");
  await page.getByLabel("Produk hasil", { exact: true }).selectOption(f.b);
  await page
    .getByLabel("Target stok siap (unit jual)", { exact: true })
    .fill("300");
  await save(page);
  expect(f.state.lots.at(-1)?.qty).toBe(297);
  expect(productStock(f.state, f.b, today()).available).toBe(300);
});

test("an owner can recover the missing legacy return details without changing physical units", async ({
  page,
}) => {
  const f = await mount(page),
    yesterday = addDays(today(), -1);
  f.post({
    type: "reconcile",
    date: yesterday,
    deliveryId: f.state.deliveries[0].id,
    salesDate: yesterday,
    receiptDate: yesterday,
    receipt: 0,
    lines: [
      {
        lineId: f.state.deliveries[0].lines[0].id,
        sold: 6,
        returned: 4,
        damaged: 0,
        remaining: 0,
        saleable: true,
      },
    ],
  });
  delete f.state.lots[0].returnedStock;
  const before = structuredClone(f.state),
    input = legacyReturnRecoveryInput(f.state, f.oldB, today())!;
  await f.show(2, "recoverLegacyReturns", input);
  await expect(
    page.getByRole("heading", { name: "Pulihkan retur lama", exact: true }),
  ).toBeVisible();
  await save(page);
  expect(f.state.lots[0]).toMatchObject({ qty: 10, ready: 4 });
  expect(productStock(f.state, f.b, today()).available).toBe(4);
  expect(f.state.movements).toEqual(before.movements);
  expect(f.state.reconciliations).toEqual(before.reconciliations);
  await f.show(3, "production");
  await page.getByLabel("Produk hasil", { exact: true }).selectOption(f.b);
  await page
    .getByLabel("Target stok siap (unit jual)", { exact: true })
    .fill("300");
  await expect(
    page.getByRole("region", { name: "Perhitungan produksi" }),
  ).toContainText("296 produksi baru = 300 stok siap");
});
