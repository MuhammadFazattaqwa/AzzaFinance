import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { orderProgress } from "../../src/features/orders/service";
import { balance } from "../../src/lib/domain/finance";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace} from './src/features/workspace';const root=createRoot(document.getElementById('root'));window.drawWorkflow=()=>{const f=window.workflow;root.render(<Workspace state={f.state} path={f.mode==='holidays'?'finance/recurring':'distribution'} role="owner" query={f.mode==='orders'?{tab:'orders',status:'all'}:{}} filter={{from:f.date,to:f.date}} actualCash={0}/>)};window.drawWorkflow();`,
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
          name: "workflow-router",
          setup(b) {
            b.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "workflow",
            }));
            b.onLoad({ filter: /.*/, namespace: "workflow" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.drawWorkflow?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page, mode: "orders" | "holidays") {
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
  post({ type: "recurringImport" });
  post({ type: "recurringOwnerSchedule" });
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    kind: "cash",
    protected: false,
    opening: 0,
  });
  const productId = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  post({
    type: "openingStock",
    productId,
    qty: 50,
    value: 0,
    estimated: true,
    expiresOn: addDays(today(), 7),
    reason: "Stok terisolasi",
  });
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/orders-holidays-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const result = execute(state, route.request().postDataJSON(), actor);
      state = result.state;
      await page.evaluate((s) => {
        (window as unknown as { workflow: { state: unknown } }).workflow.state =
          s;
      }, state);
      await route.fulfill({
        json: { sourceId: result.sourceId, revision: state.revision },
      });
    } catch (e) {
      await route.fulfill({
        status: 422,
        json: { error: e instanceof Error ? e.message : "Gagal" },
      });
    }
  });
  await page.goto("/orders-holidays-preview");
  await page.evaluate((f) => Object.assign(window, { workflow: f }), {
    state,
    date: today(),
    mode,
  });
  await page.addScriptTag({ content: script });
  return {
    get state() {
      return state;
    },
    accountId,
    productId,
  };
}
async function save(page: Page) {
  const d = page.getByRole("dialog");
  await d.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await d.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    d.getByRole("heading", { name: /Catatan tersimpan|Pencatatan berhasil/ }),
  ).toBeVisible();
  await d.getByRole("button", { name: "Selesai", exact: true }).click();
  await expect(d).toHaveCount(0);
}
for (const width of [1280, 390])
  test(`firm outlet orders must be handed over in full and become sales at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page, "orders");
    await page
      .getByRole("button", { name: "Tambah pesanan", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Produk", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("combobox", { name: "Produk", exact: true })
        .locator(`option[value="${f.productId}"]`),
    ).toHaveCount(1);
    await page
      .getByRole("combobox", { name: "Produk", exact: true })
      .selectOption(f.productId);
    await page.getByLabel("Jumlah dipesan", { exact: true }).fill("30");
    await save(page);
    expect(f.state.orders).toHaveLength(1);
    expect(f.state.lots[0].ready).toBe(50);
    expect(f.state.receipts).toHaveLength(0);
    await page
      .getByRole("button", { name: "Serahkan pesanan", exact: true })
      .click();
    await expect(
      page.getByLabel("Lapak pemesan", { exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByLabel("Pembayaran diterima sekarang (Rp)", { exact: true }),
    ).toHaveValue("66000");
    await expect(page.getByLabel("Akun penerima", { exact: true })).toHaveValue(
      f.accountId,
    );
    await page.getByLabel("Jumlah unit jual", { exact: true }).fill("20");
    await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(
      "seluruh jumlah pesanan",
    );
    expect(f.state.sales).toHaveLength(0);
    expect(f.state.lots[0].ready).toBe(50);
    await page.getByLabel("Jumlah unit jual", { exact: true }).fill("30");
    await save(page);
    expect(orderProgress(f.state, f.state.orders[0])).toMatchObject({
      status: "Selesai",
      remaining: 0,
    });
    expect(f.state.lots[0].ready).toBe(20);
    expect(f.state.deliveries).toHaveLength(0);
    expect(f.state.sales[0]).toMatchObject({
      orderId: f.state.orders[0].id,
      qty: 30,
      amount: 66000,
    });
    expect(balance(f.state, f.accountId)).toBe(66000);
    await expect(page.locator(".order-payment-status:visible")).toContainText(
      "Lunas",
    );
    await expect(
      page.getByRole("button", { name: "Serahkan pesanan", exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("direct customer orders create sales and cash only when handed over", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const f = await mount(page, "orders");
  await page
    .getByRole("button", { name: "Tambah pesanan", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Pesanan untuk", exact: true })
    .selectOption("direct");
  await page.getByLabel("Nama pelanggan", { exact: true }).fill("Bu Sari");
  await page
    .getByRole("combobox", { name: "Produk", exact: true })
    .selectOption(f.productId);
  await page.getByLabel("Jumlah dipesan", { exact: true }).fill("5");
  await save(page);
  expect(balance(f.state, f.accountId)).toBe(0);
  await page
    .getByRole("button", { name: "Serahkan pesanan", exact: true })
    .click();
  await expect(
    page.getByLabel("Pembayaran diterima sekarang (Rp)", { exact: true }),
  ).toHaveValue("11000");
  await expect(
    page.getByLabel("Nama pelanggan", { exact: true }),
  ).toHaveAttribute("readonly", "");
  await page
    .getByLabel("Pembayaran diterima sekarang (Rp)", { exact: true })
    .fill("11000");
  await page
    .getByLabel("Akun penerima", { exact: true })
    .selectOption(f.accountId);
  await save(page);
  expect(balance(f.state, f.accountId)).toBe(11000);
  expect(f.state.sales[0].orderId).toBe(f.state.orders[0].id);
  expect(f.state.deliveries).toHaveLength(0);
});

test("an explicitly unpaid completed order shows its debt and can be paid without changing stock again", async ({
  page,
}) => {
  const f = await mount(page, "orders");
  await page
    .getByRole("button", { name: "Tambah pesanan", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Produk", exact: true })
    .selectOption(f.productId);
  await page.getByLabel("Jumlah dipesan", { exact: true }).fill("10");
  await save(page);
  await page
    .getByRole("button", { name: "Serahkan pesanan", exact: true })
    .click();
  await page
    .getByLabel("Pembayaran diterima sekarang (Rp)", { exact: true })
    .fill("0");
  await expect(
    page.getByText(
      "Pembayaran Rp0: tidak ada uang masuk. Pesanan akan tercatat sebagai piutang.",
      { exact: true },
    ),
  ).toBeVisible();
  await save(page);
  await expect(page.locator(".order-payment-status:visible")).toContainText(
    "Belum dibayar",
  );
  expect(balance(f.state, f.accountId)).toBe(0);
  const lots = structuredClone(f.state.lots),
    sales = structuredClone(f.state.sales);
  await page
    .getByRole("button", { name: "Catat pembayaran", exact: true })
    .click();
  await expect(
    page.getByLabel("Setoran diterima (Rp)", { exact: true }),
  ).toHaveValue("22000");
  await save(page);
  await expect(page.locator(".order-payment-status:visible")).toContainText(
    "Lunas",
  );
  expect(balance(f.state, f.accountId)).toBe(22000);
  expect(f.state.lots).toEqual(lots);
  expect(f.state.sales).toEqual(sales);
});
test("owners select holiday exceptions and can cancel without changing cash or loan balances", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const f = await mount(page, "holidays"),
    before = structuredClone(f.state.debts);
  await page.getByRole("button", { name: "Tandai libur", exact: true }).click();
  await page.getByLabel("Alasan libur", { exact: true }).fill("Tahun Baru");
  await page.getByRole("checkbox", { name: /BAYARAN EMY/i }).check();
  await page.getByRole("checkbox", { name: /BELANJA/i }).check();
  await save(page);
  const belanja = page.locator(".commitment-row").filter({
    has: page.getByRole("heading", { name: "BELANJA", exact: true }),
  });
  await expect(belanja).toContainText("Rp0");
  await expect(belanja).toContainText("Libur");
  await expect(
    belanja.getByRole("button", { name: "Bayar", exact: true }),
  ).toHaveCount(0);
  expect(f.state.debts).toEqual(before);
  expect(balance(f.state, f.accountId)).toBe(0);
  await page.getByText("Hari libur · 1 aktif", { exact: true }).click();
  await page
    .getByRole("button", { name: "Batalkan libur", exact: true })
    .click();
  await page
    .getByLabel("Alasan pembatalan", { exact: true })
    .fill("Usaha tetap buka");
  await save(page);
  await expect(belanja).toContainText("Rp50.000");
  expect(f.state.holidays[0].status).toBe("cancelled");
  expect(f.state.debts).toEqual(before);
});
