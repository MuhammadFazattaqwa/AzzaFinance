import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { businessDayFixture } from "../helpers/business-day";
import { businessDayCsv } from "../../src/features/reporting/business-day-report";
import { parseFilter, toCsv } from "../../src/features/reporting/service";
import { dateLabel } from "../../src/lib/formatting";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Dashboard} from './src/features/reporting/dashboard';import {Workspace} from './src/features/workspace';import {parseFilter} from './src/features/reporting/service';import {cashTotal} from './src/lib/domain/finance';const root=createRoot(document.getElementById('root'));window.drawDaily=()=>{const f=window.daily,q=Object.fromEntries(new URLSearchParams(location.search)),filter=parseFilter(q,f.date),props={state:f.state,filter,role:f.role,actualCash:cashTotal(f.state)};root.render(location.pathname==='/reports'?<Workspace {...props} path="reports" query={q}/>:<Dashboard {...props}/>)};document.addEventListener('click',e=>{const a=e.target.closest('a');if(a?.getAttribute('href')?.startsWith('/reports')){e.preventDefault();e.stopPropagation();history.pushState(null,'',a.getAttribute('href'));window.drawDaily();}},true);document.addEventListener('submit',e=>{const f=e.target;if(['/', '/reports'].includes(new URL(f.action).pathname)){e.preventDefault();history.pushState(null,'',new URL(f.action).pathname+'?'+new URLSearchParams(new FormData(f)));window.drawDaily();}},true);window.drawDaily();`,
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
          name: "daily-router",
          setup(b) {
            b.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "daily-test",
            }));
            b.onLoad({ filter: /.*/, namespace: "daily-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.drawDaily?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page, materials = true, role = "owner") {
  const f = businessDayFixture();
  if (materials) f.buy();
  f.reconcile(f.ship());
  f.post({
    type: "cash",
    date: f.day,
    category: "expense",
    accountId: f.accountId,
    amount: 20000,
    description: "Transportasi",
  });
  f.post({ type: "recurringImport" });
  const motor = f.state.recurringRules.find((r) => r.code.endsWith("-motor"))!;
  f.post({
    type: "recurringPay",
    date: f.day,
    ruleId: motor.id,
    chargeDate: f.day,
    amount: 41000,
    accountId: f.accountId,
  });
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route(/http:\/\/127\.0\.0\.1:3100\/(?:reports)?\?.*/, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="page-content"><div id="root"></div></main></body></html>`,
    }),
  );
  await page.route("**/api/reports?**", (route) => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams),
      csv = businessDayCsv(f.state, parseFilter(q, f.late), q.section, q.q);
    return route.fulfill({
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=harian.csv",
      },
      body: toCsv(csv.headers, csv.rows),
    });
  });
  await page.goto(`/?from=${f.day}&to=${f.day}`);
  await page.evaluate((data) => Object.assign(window, { daily: data }), {
    state: f.state,
    role,
    date: f.late,
  });
  await page.addScriptTag({ content: script });
  return {
    fixture: f,
    async receive() {
      f.receive(220000);
      await page.evaluate((s) => {
        (
          window as unknown as {
            daily: { state: unknown };
            drawDaily: () => void;
          }
        ).daily.state = s;
        (window as unknown as { drawDaily: () => void }).drawDaily();
      }, f.state);
    },
  };
}
const rows = (page: Page) =>
  page.locator(".table-scroll tbody tr:visible,.table-mobile-row:visible");
for (const width of [1280, 390])
  test(`setoran terlambat kembali ke kiriman asal, laba dan kas tetap benar pada ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const { fixture: f, receive } = await mount(page);
    await expect(
      page.getByRole("heading", { name: "Omzet & laba harian", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Biaya per produk", { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".chart-summary")).toContainText("Rp220.000");
    await expect(page.locator(".chart-summary")).toContainText("Rp100.000");
    await page
      .locator(".chart-footer")
      .getByRole("link", { name: "Lihat laporan", exact: false })
      .click();
    await expect(
      page.getByRole("heading", { name: "Omzet & laba per hari", exact: true }),
    ).toBeVisible();
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByLabel("Tanggal mulai", { exact: true })).toHaveValue(
      f.day,
    );
    await receive();
    await expect(
      page
        .locator(".summary-card")
        .filter({ hasText: "Setoran terkait kiriman" }),
    ).toContainText("Rp220.000");
    await expect(
      page.locator(".summary-card").filter({ hasText: "Laba harian" }),
    ).toContainText("Rp100.000");
    await rows(page)
      .getByRole("link", { name: "Lihat setoran", exact: false })
      .click();
    await expect(
      page.getByLabel("Isi laporan harian", { exact: true }),
    ).toHaveValue("receipts");
    await expect(rows(page)).toContainText(dateLabel(f.day));
    await expect(rows(page)).toContainText(dateLabel(f.late));
    await expect(rows(page)).toContainText("MBAK TRI");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Ekspor CSV", exact: true }).click();
    const csv = readFileSync((await (await downloadPromise).path())!, "utf8");
    expect(csv).toContain(`"${f.day}","${f.late}","MBAK TRI","220000"`);
    await page
      .getByLabel("Isi laporan harian", { exact: true })
      .selectOption("cash");
    await page.getByLabel("Tanggal mulai", { exact: true }).fill(f.before);
    await page.getByLabel("Tanggal akhir", { exact: true }).fill(f.before);
    await page.getByRole("button", { name: "Terapkan", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Pengeluaran harian", exact: true }),
    ).toBeVisible();
    await expect(rows(page)).toContainText("Rp100.000");
    await page.getByLabel("Tanggal mulai", { exact: true }).fill(f.late);
    await page.getByLabel("Tanggal akhir", { exact: true }).fill(f.late);
    await page.getByRole("button", { name: "Terapkan", exact: true }).click();
    await expect(rows(page)).toContainText("Rp220.000");
    expect(
      f.state.ledger.filter((l) => l.category === "receipt")[0],
    ).toMatchObject({ date: f.late, amount: 220000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("kiriman dari stok awal tanpa belanja tidak menampilkan laba palsu nol-biaya", async ({
  page,
}) => {
  await mount(page, false);
  await expect(page.locator(".chart-summary")).toContainText("Belum lengkap");
  await expect(page.getByText("Biaya per produk", { exact: true })).toHaveCount(
    0,
  );
  await page
    .locator(".chart-footer")
    .getByRole("link", { name: "Lihat laporan", exact: false })
    .click();
  await expect(rows(page)).toContainText("Belum lengkap");
  await expect(
    page.getByText(/tanpa catatan belanja bahan hari sebelumnya/),
  ).toBeVisible();
});
