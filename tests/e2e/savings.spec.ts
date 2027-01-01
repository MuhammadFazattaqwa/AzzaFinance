import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
import {
  balance,
  cashTotal,
  reserved,
  savingsTotal,
} from "../../src/lib/domain/finance";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace} from './src/features/workspace';const root=createRoot(document.getElementById('root'));window.drawSavings=()=>{const f=window.savings;root.render(<Workspace state={f.state} path={location.pathname.replace(/^\\//,'')} role={f.role} query={Object.fromEntries(new URLSearchParams(location.search))} filter={{from:f.date,to:f.date}} actualCash={0}/>)};document.addEventListener('click',e=>{const a=e.target.closest('a');if(a?.getAttribute('href')?.startsWith('/finance/savings')){e.preventDefault();e.stopPropagation();history.pushState(null,'',a.getAttribute('href'));window.drawSavings();}},true);window.drawSavings();`,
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
          name: "savings-router",
          setup(b) {
            b.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "savings-test",
            }));
            b.onLoad({ filter: /.*/, namespace: "savings-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.drawSavings?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page, role = "owner") {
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
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    kind: "cash",
    opening: 220000,
    protected: false,
  });
  const savingsId = post({
    type: "account",
    name: "TABUNGAN",
    kind: "savings",
    opening: 19500,
    protected: false,
  });
  const emptyId = post({
    type: "account",
    name: "Rekening kosong",
    kind: "bank",
    opening: 0,
    protected: false,
  });
  // Existing legacy duplicate names remain editable and distinguishable by type.
  state.accounts.find((a) => a.id === emptyId)!.name = "TABUNGAN";
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/finance/savings**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="page-content"><div id="root"></div></main></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const result = execute(state, route.request().postDataJSON(), actor);
      state = result.state;
      await page.evaluate((s) => {
        (window as unknown as { savings: { state: unknown } }).savings.state =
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
  await page.goto("/finance/savings");
  await page.evaluate((f) => Object.assign(window, { savings: f }), {
    state,
    date: today(),
    role,
  });
  await page.addScriptTag({ content: script });
  return {
    get state() {
      return state;
    },
    accountId,
    savingsId,
    emptyId,
  };
}
const rows = (page: Page) =>
  page.locator(".table-scroll tbody tr:visible,.table-mobile-row:visible");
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
  test(`pemilik melihat, mengubah, menghapus dan memulihkan akun pada ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page),
      ledger = structuredClone(f.state.ledger);
    await expect(
      page.getByRole("heading", { name: "Daftar akun", exact: true }),
    ).toBeVisible();
    const bank = rows(page).filter({ hasText: "Rekening bank" });
    await expect(bank).toHaveCount(1);
    const tab = rows(page)
      .filter({ hasText: "TABUNGAN" })
      .filter({ hasNotText: "Rekening bank" });
    await expect(tab).toHaveCount(1);
    await tab.getByRole("button", { name: "Ubah", exact: true }).click();
    await expect(
      page.getByLabel("Saldo pembukaan (Rp)", { exact: true }),
    ).toHaveCount(0);
    await page.getByLabel("Nama akun", { exact: true }).fill("Dana darurat");
    await page
      .getByLabel("Jenis akun", { exact: true })
      .selectOption("savings");
    await save(page);
    expect(f.state.ledger).toEqual(ledger);
    expect(cashTotal(f.state)).toBe(239500);
    await rows(page)
      .filter({ hasText: "Dana darurat" })
      .getByRole("link", { name: "Rincian", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Dana darurat", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Riwayat transaksi akun",
        exact: true,
      }),
    ).toBeVisible();
    await expect(rows(page).filter({ hasText: "Saldo pembukaan" })).toHaveCount(
      1,
    );
    await expect(rows(page).filter({ hasText: "Dana darurat" })).toHaveCount(1);
    await page
      .getByRole("link", { name: "Kembali ke tabungan", exact: false })
      .click();
    await rows(page)
      .filter({ hasText: "Dana darurat" })
      .getByRole("button", { name: "Hapus", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cek ulang", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("Saldo akun harus Rp0");
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    await rows(page)
      .filter({ hasText: "Rekening bank" })
      .getByRole("button", { name: "Ubah", exact: true })
      .click();
    await page.getByLabel("Nama akun", { exact: true }).fill("Rekening kosong");
    await save(page);
    await rows(page)
      .filter({ hasText: "Rekening kosong" })
      .getByRole("button", { name: "Hapus", exact: true })
      .click();
    await save(page);
    expect(f.state.accounts.find((a) => a.id === f.emptyId)?.archived).toBe(
      true,
    );
    await expect(rows(page).filter({ hasText: "Rekening kosong" })).toHaveCount(
      0,
    );
    await page
      .getByRole("button", { name: "Transfer uang", exact: true })
      .click();
    await expect(
      page
        .getByLabel("Akun asal", { exact: true })
        .locator(`option[value="${f.emptyId}"]`),
    ).toHaveCount(0);
    await expect(page.getByLabel("Akun asal", { exact: true })).toHaveValue(
      f.accountId,
    );
    await expect(page.getByLabel("Akun tujuan", { exact: true })).toHaveValue(
      f.savingsId,
    );
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    await page.getByText("Akun dan pos yang dihapus", { exact: false }).click();
    await rows(page)
      .filter({ hasText: "Rekening kosong" })
      .getByRole("button", { name: "Pulihkan", exact: true })
      .click();
    await save(page);
    expect(f.state.accounts.find((a) => a.id === f.emptyId)?.archived).toBe(
      false,
    );
    expect(f.state.ledger).toEqual(ledger);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("pos tabungan bisa diubah dan dihapus tanpa menambah atau mengurangi uang", async ({
  page,
}) => {
  const f = await mount(page);
  const ledger = structuredClone(f.state.ledger);
  await page.getByText("Pos tabungan (opsional)", { exact: true }).click();
  await page
    .getByRole("button", { name: "Tambah pos tabungan", exact: true })
    .click();
  await page.getByLabel("Nama pos", { exact: true }).fill("Cadangan alat");
  await page
    .getByLabel("Akun sumber", { exact: true })
    .selectOption(f.accountId);
  await page
    .getByLabel("Saldo alokasi baru (Rp)", { exact: true })
    .fill("10000");
  await save(page);
  expect(reserved(f.state, f.accountId)).toBe(10000);
  expect(savingsTotal(f.state)).toBe(29500);
  await rows(page)
    .filter({ hasText: "Cadangan alat" })
    .getByRole("button", { name: "Ubah", exact: true })
    .click();
  await page
    .getByLabel("Saldo alokasi baru (Rp)", { exact: true })
    .fill("15000");
  await save(page);
  expect(reserved(f.state, f.accountId)).toBe(15000);
  await rows(page)
    .filter({ hasText: "Cadangan alat" })
    .getByRole("button", { name: "Hapus", exact: true })
    .click();
  await save(page);
  expect(reserved(f.state, f.accountId)).toBe(0);
  expect(savingsTotal(f.state)).toBe(19500);
  expect(balance(f.state, f.accountId)).toBe(220000);
  expect(f.state.ledger).toEqual(ledger);
  await expect(rows(page).filter({ hasText: "Cadangan alat" })).toHaveCount(0);
});
test("jenis tabungan baru dan transfer tersimpan, dengan total kas tetap", async ({
  page,
}) => {
  const f = await mount(page);
  await page
    .getByRole("button", { name: "Tambah tabungan", exact: true })
    .click();
  await page
    .getByLabel("Nama akun", { exact: true })
    .fill("Tabungan pendidikan");
  await expect(page.getByLabel("Jenis akun", { exact: true })).toHaveValue(
    "savings",
  );
  await save(page);
  const id = f.state.accounts.find((a) => a.name === "Tabungan pendidikan")!.id;
  await page
    .getByRole("button", { name: "Transfer uang", exact: true })
    .click();
  await page.getByLabel("Akun tujuan", { exact: true }).selectOption(id);
  await page.getByLabel("Nominal transfer (Rp)", { exact: true }).fill("5000");
  await save(page);
  expect(balance(f.state, id)).toBe(5000);
  expect(cashTotal(f.state)).toBe(239500);
});
test("operator tidak dapat membuka rincian atau mengelola tabungan", async ({
  page,
}) => {
  await mount(page, "operator");
  await expect(
    page.getByRole("heading", { name: "Akses khusus pemilik", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tambah tabungan", exact: true }),
  ).toHaveCount(0);
});

test("kategori pengeluaran bisa dikoreksi tanpa mencatat uang keluar kedua", async ({
  page,
}) => {
  const f = await mount(page);
  await page.evaluate((d) => {
    history.replaceState(null, "", `/finance/transactions?from=${d}&to=${d}`);
    (window as unknown as { drawSavings: () => void }).drawSavings();
  }, today());
  await page
    .getByRole("button", { name: "Catat transaksi", exact: true })
    .click();
  await page
    .getByLabel("Jenis transaksi", { exact: true })
    .selectOption("withdrawal");
  await page.getByLabel("Akun", { exact: true }).selectOption(f.accountId);
  await page.getByLabel("Nominal (Rp)", { exact: true }).fill("10000");
  await page.getByLabel("Keterangan", { exact: true }).fill("Bayar Tahlilan");
  await save(page);
  const ledger = structuredClone(f.state.ledger),
    source = f.state.ledger.at(-1)!.source;
  await page
    .getByRole("button", { name: "Ubah kategori", exact: true })
    .click();
  await page
    .getByLabel("Pengeluaran yang dikoreksi", { exact: true })
    .selectOption(source);
  await page
    .getByLabel("Kategori yang benar", { exact: true })
    .selectOption("expense");
  await page
    .getByLabel("Alasan koreksi", { exact: true })
    .fill("Iuran tahlilan diakui sebagai biaya usaha");
  await save(page);
  expect(f.state.ledger).toEqual(ledger);
  expect(balance(f.state, f.accountId)).toBe(210000);
  await expect(rows(page).filter({ hasText: "Bayar Tahlilan" })).toContainText(
    "Beban operasional",
  );
  expect(f.state.operations.at(-1)?.cashCategoryChange).toMatchObject({
    sourceId: source,
    fromCategory: "withdrawal",
    toCategory: "expense",
  });
});
