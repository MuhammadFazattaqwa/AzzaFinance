import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { balance, receiptFree, receiptNet } from "../../src/lib/domain/finance";

test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import * as Dialog from '@radix-ui/react-dialog';import {CommandEditor} from './src/components/forms/command-form';import {Workspace} from './src/features/workspace';const root=createRoot(document.getElementById('root'));window.showDeductionApp=()=>{const f=window.deductionFixture;root.render(f.mode==='settlements'?<Workspace state={f.state} role="owner" path="settlements" query={{}} filter={{from:f.date,to:f.date}} actualCash={0}/>:<Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content" aria-describedby="command-description"><CommandEditor key={f.step} kind={f.kind} state={f.state} initial={f.initial} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>)};window.showDeductionApp();`,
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
          name: "isolated-router",
          setup(build) {
            build.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "deduction-test",
            }));
            build.onLoad({ filter: /.*/, namespace: "deduction-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.showDeductionApp?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(
  page: Page,
  mode: "receipt" | "reconcile" | "settlements" | "ordinary",
  sameSource = false,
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
  post({ type: "recurringImport", date: addDays(today(), -1) });
  const rule = state.recurringRules.find((item) =>
    item.code.endsWith("-mama-titik"),
  )!;
  post({
    type: "account",
    name: "Rekening lain",
    kind: "bank",
    opening: 0,
    protected: false,
  });
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    kind: "cash",
    opening: 0,
    protected: false,
  });
  const outletId =
    mode === "ordinary"
      ? post({
          type: "outlet",
          name: "Lapak biasa",
          contact: "",
          schedule: "",
          prices: {},
        })
      : rule.outletId;
  let deliveryId = "";
  if (mode === "reconcile") {
    const productId = post({
      type: "product",
      name: "Produk uji",
      unit: "Biji",
      price: 2235,
    });
    const lotId = post({
      type: "openingStock",
      productId,
      qty: 100,
      value: 0,
      estimated: true,
      expiresOn: today(),
      reason: "Stok uji",
    });
    deliveryId = post({
      type: "delivery",
      outletId: rule.outletId,
      lines: [{ lotId, qty: 100, price: 2235 }],
    });
  } else {
    const invoice = post({
      type: "openingReceivable",
      outletId,
      amount: 223500,
      reason: "Tagihan penjualan uji",
    });
    if (mode === "settlements") {
      if (!sameSource)
        post({
          type: "recurringPay",
          ruleId: rule.id,
          chargeDate: today(),
          amount: 50000,
        });
      post({
        type: "receipt",
        outletId: rule.outletId,
        accountId,
        amount: 223500,
        ...(sameSource
          ? {
              deduction: {
                ruleId: rule.id,
                chargeDate: today(),
                amount: 50000,
              },
            }
          : {}),
      });
      if (!sameSource)
        post({
          type: "allocate",
          receiptId: state.receipts[0].id,
          saleId: invoice,
          amount: 173500,
        });
    }
  }
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/mama-deduction-preview", (route) =>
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
        const w = window as unknown as { deductionFixture: { state: unknown } };
        w.deductionFixture.state = s;
      }, state);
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
  await page.goto("/mama-deduction-preview");
  const initial =
    mode === "reconcile"
      ? { deliveryId, salesDate: today(), receiptDate: today() }
      : { outletId };
  await page.evaluate(
    (fixture) => Object.assign(window, { deductionFixture: fixture }),
    {
      state,
      date: today(),
      mode,
      kind: mode === "ordinary" ? "receipt" : mode,
      initial,
      step: 1,
    },
  );
  await page.addScriptTag({ content: script });
  return {
    get state() {
      return state;
    },
    accountId,
    rule,
    async reopen() {
      await page.evaluate(() => {
        const w = window as unknown as {
          deductionFixture: { step: number; initial: Record<string, unknown> };
          showDeductionApp: () => void;
        };
        w.deductionFixture.step++;
        w.showDeductionApp();
      });
    },
  };
}
async function save(page: Page) {
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil", exact: true }),
  ).toBeVisible();
}

test("Mama Titik is automatically deducted once; Rp223,500 creates Rp173,500 cash", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const f = await mount(page, "receipt");
  await page
    .getByLabel("Setoran sebelum potongan (Rp)", { exact: true })
    .fill("223500");
  await expect(
    page.getByRole("checkbox", {
      name: "Potong tanggungan otomatis dari setoran toko",
    }),
  ).toBeChecked();
  await expect(page.locator(".posting-preview")).toContainText("Rp173.500");
  await save(page);
  expect(f.state.receipts[0]).toMatchObject({
    amount: 173500,
    grossAmount: 223500,
  });
  expect(receiptFree(f.state, f.state.receipts[0].id)).toBe(0);
  expect(balance(f.state, f.accountId)).toBe(173500);
  await f.reopen();
  await page
    .getByLabel("Setoran sebelum potongan (Rp)", { exact: true })
    .fill("100000");
  await expect(
    page.getByRole("checkbox", {
      name: "Potong tanggungan otomatis dari setoran toko",
    }),
  ).not.toBeChecked();
  await save(page);
  expect(f.state.recurringPayments).toHaveLength(1);
  expect(balance(f.state, f.accountId)).toBe(273500);
});

test("reconciliation shows gross sales, Rp50,000 deduction and net cash before posting", async ({
  page,
}) => {
  const f = await mount(page, "reconcile");
  await page.getByRole("checkbox", { name: /Laporan barang lengkap/ }).check();
  await page
    .getByLabel("Setoran sebelum potongan (Rp)", { exact: true })
    .fill("223500");
  await page
    .getByLabel("Akun penerima setoran", { exact: true })
    .selectOption(f.accountId);
  await expect(page.locator(".posting-preview")).toContainText("Rp173.500");
  await save(page);
  expect(f.state.sales[0].amount).toBe(223500);
  expect(f.state.offsets[0].amount).toBe(50000);
  expect(balance(f.state, f.accountId)).toBe(173500);
});

for (const sameSource of [false, true])
  test(`the existing gross receipt is corrected without paying again (same transaction: ${sameSource})`, async ({
    page,
  }) => {
    const f = await mount(page, "settlements", sameSource),
      oldReceipts = structuredClone(f.state.receipts),
      oldPayments = structuredClone(f.state.recurringPayments);
    await page
      .getByRole("button", { name: "Terapkan potongan", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Koreksi potongan setoran",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByLabel("Potongan setoran (Rp)", { exact: true }),
    ).toHaveValue("50000");
    await expect(page.getByRole("dialog").locator(".alert-info")).toContainText(
      "Rp173.500",
    );
    await save(page);
    await page.getByRole("button", { name: "Selesai", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Terapkan potongan", exact: true }),
    ).toHaveCount(0);
    const row = page.getByRole("row").filter({ hasText: /Mama Titik/i });
    await expect(row.locator("td").nth(2)).toContainText("Rp173.500");
    await expect(row.locator("td").nth(3)).toHaveText("Rp0");
    expect(f.state.receipts).toEqual(oldReceipts);
    expect(f.state.recurringPayments).toEqual(oldPayments);
    expect(receiptNet(f.state, f.state.receipts[0].id)).toBe(173500);
    expect(balance(f.state, f.accountId)).toBe(173500);
  });

test("an ordinary outlet's receipt defaults to DANA SETORAN and pays its invoice in full without a deduction", async ({
  page,
}) => {
  const f = await mount(page, "ordinary");
  await expect(page.getByLabel("Akun penerima", { exact: true })).toHaveValue(
    f.accountId,
  );
  await expect(
    page.getByRole("checkbox", {
      name: "Potong tanggungan otomatis dari setoran toko",
    }),
  ).toHaveCount(0);
  await page
    .getByLabel("Setoran diterima (Rp)", { exact: true })
    .fill("223500");
  await save(page);
  const receipt = f.state.receipts[0];
  expect(receiptFree(f.state, receipt.id)).toBe(0);
  expect(balance(f.state, f.accountId)).toBe(223500);
  expect(f.state.recurringPayments).toHaveLength(0);
  expect(f.state.allocations).toMatchObject([
    { receiptId: receipt.id, amount: 223500 },
  ]);
});
