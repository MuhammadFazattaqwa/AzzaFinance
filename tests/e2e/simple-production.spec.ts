import { test, expect } from "@playwright/test";
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
import { replenishmentFromTemplate } from "../../src/features/materials/template-purchase";
import { productionStockCorrectionInput } from "../../src/features/production/stock-correction";

test.use({ screenshot: "off" });
test("production only records products; remaining materials reduce the next purchase", async ({
  page,
}) => {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>) => {
    const result = execute(
      state,
      { key: randomUUID(), date: today(), ...command },
      actor,
    );
    state = result.state;
    return result.sourceId;
  };
  const material = post({
    type: "material",
    name: "Tahu Putih",
    unit: "biji",
    referencePrice: 1250,
  });
  post({
    type: "openingMaterial",
    materialId: material,
    qty: "140",
    value: 175000,
    reason: "Stok awal",
  });
  const product = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "biji",
    price: 2200,
  });
  const outlet = post({
    type: "outlet",
    name: "Lapak uji",
    contact: "",
    schedule: "",
    prices: {},
  });
  const account = post({
    type: "account",
    name: "Kas uji",
    kind: "cash",
    opening: 1000000,
    protected: false,
  });
  const script = buildSync({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import * as Dialog from '@radix-ui/react-dialog';import {CommandEditor} from './src/components/forms/command-form';const root=createRoot(document.getElementById('root'));window.showSimpleWorkflow=()=>{const fixture=window.simpleFixture;root.render(<Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content" aria-describedby="command-description"><CommandEditor key={fixture.step} kind={fixture.kind} state={fixture.state} initial={fixture.initial} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>)};window.showSimpleWorkflow();`,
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
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/simple-production-preview", (route) =>
    route.fulfill({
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
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/simple-production-preview");
  await page.evaluate(
    (fixture) => Object.assign(window, { simpleFixture: fixture }),
    { state, step: 1, kind: "production", initial: {} },
  );
  await page.addScriptTag({ content: script });
  await expect(
    page.getByRole("heading", { name: "Catat hasil produksi" }),
  ).toBeVisible();
  await expect(page.getByText("Pemakaian bahan", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByLabel("Alokasi total biaya SKU (Rp)", { exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Produk hasil", { exact: true }).selectOption(product);
  await page.getByLabel("Hasil aktual (unit jual)", { exact: true }).fill("20");
  const save = async () => {
    await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Pencatatan berhasil" }),
    ).toBeVisible();
  };
  await save();
  expect(state.lots[0]).toMatchObject({ qty: 20, ready: 20, uncosted: true });
  expect(state.materials[0].qty).toBe("140");
  const show = async (
    step: number,
    kind: string,
    initial: Record<string, unknown>,
  ) => {
    await page.evaluate(
      (fixture) => {
        Object.assign(window, { simpleFixture: fixture });
        (
          window as unknown as { showSimpleWorkflow: () => void }
        ).showSimpleWorkflow();
      },
      { state, step, kind, initial },
    );
  };
  await show(2, "delivery", { outletId: outlet });
  await page
    .getByLabel("Produk & lot", { exact: true })
    .selectOption(state.lots[0].id);
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("10");
  await save();
  expect(state.lots[0].ready).toBe(10);
  expect(state.sales).toEqual([]);
  const deliveriesBeforeCorrection = structuredClone(state.deliveries),
    originalBatch = structuredClone(state.batches);
  await show(
    20,
    "correctProductionStock",
    productionStockCorrectionInput(state, state.lots[0].id)!,
  );
  await expect(
    page.getByRole("heading", { name: "Ubah jumlah hasil produksi" }),
  ).toBeVisible();
  await page
    .getByLabel("Jumlah produksi yang benar", { exact: true })
    .fill("9");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("minimal 10");
  expect(state.lots[0].qty).toBe(20);
  await page
    .getByLabel("Jumlah produksi yang benar", { exact: true })
    .fill("22");
  await expect(
    page.getByText(/Stok siap setelah koreksi: 12 biji\./),
  ).toBeVisible();
  await save();
  expect(state.lots[0]).toMatchObject({ qty: 22, ready: 12 });
  expect(state.deliveries).toEqual(deliveriesBeforeCorrection);
  expect(state.batches).toEqual(originalBatch);
  await show(21, "delivery", { outletId: outlet });
  await page
    .getByLabel("Produk & lot", { exact: true })
    .selectOption(state.lots[0].id);
  await page.getByLabel("Jumlah unit jual", { exact: true }).fill("12");
  await save();
  expect(state.lots[0].ready).toBe(0);
  expect(state.deliveries).toHaveLength(2);
  const template = {
    title: "Kebutuhan harian",
    products: [{ name: "Tahu Bakso", qty: 20, price: 2200 }],
    materials: [
      { name: "Tahu Putih", qty: "140", price: 1250, usedQty: "140" },
    ],
    additionalCost: 0,
    cycles: 30,
    assumeAllSold: true,
  };
  await show(3, "purchase", replenishmentFromTemplate(state, template));
  await page.getByLabel("Sisa sebelum belanja", { exact: true }).fill("20");
  await expect(page.getByLabel("Beli hari ini", { exact: true })).toHaveValue(
    "120",
  );
  await expect(
    page.getByLabel("Total biaya baris (Rp)", { exact: true }),
  ).toHaveValue("150000");
  await page
    .getByLabel("Akun pembayaran (untuk tunai)", { exact: true })
    .selectOption(account);
  await save();
  expect(state.materials[0]).toMatchObject({ qty: "140", value: 175000 });
  expect(state.purchases).toHaveLength(1);
  expect(state.purchases[0].total).toBe(150000);
  expect(
    state.ledger.filter((entry) => entry.category === "purchase"),
  ).toMatchObject([{ amount: -150000 }]);
  await show(4, "purchase", replenishmentFromTemplate(state, template));
  await page.getByLabel("Sisa sebelum belanja", { exact: true }).fill("140");
  await expect(page.getByLabel("Beli hari ini", { exact: true })).toHaveValue(
    "0",
  );
  await save();
  expect(state.purchases).toHaveLength(1);
  expect(state.materials[0].qty).toBe("140");
  expect(
    state.ledger.filter((entry) => entry.category === "purchase"),
  ).toHaveLength(1);
  await show(5, "purchase", {});
  await expect(
    page.getByLabel("Kebutuhan sesuai template", { exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Bahan", { exact: true }).selectOption(material);
  await page.getByLabel("Sisa sebelum belanja", { exact: true }).fill("100");
  await page.getByLabel("Beli hari ini", { exact: true }).fill("10");
  await expect(
    page.getByLabel("Total biaya baris (Rp)", { exact: true }),
  ).toHaveValue("12500");
  await page
    .getByLabel("Akun pembayaran (untuk tunai)", { exact: true })
    .selectOption(account);
  await save();
  expect(state.materials[0]).toMatchObject({ qty: "110", value: 137500 });
  expect(state.purchases).toHaveLength(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
