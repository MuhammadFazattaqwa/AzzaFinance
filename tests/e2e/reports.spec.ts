import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { reportFixture } from "../helpers/reporting";
import {
  applicableFilter,
  parseFilter,
  report,
  toCsv,
} from "../../src/features/reporting/service";
import { recurringReportCsv } from "../../src/features/reporting/recurring-report";
import { salesReportCsv } from "../../src/features/reporting/sales-report";
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {Workspace} from './src/features/workspace';import {parseFilter} from './src/features/reporting/service';const root=createRoot(document.getElementById('root'));window.drawReports=()=>{const f=window.reports,q=Object.fromEntries(new URLSearchParams(location.search));root.render(<Workspace state={f.state} path="reports" role={f.role} query={q} filter={parseFilter(q,f.date)} actualCash={0}/>)};document.addEventListener('click',e=>{const a=e.target.closest('a');if(a?.getAttribute('href')?.startsWith('/reports')){e.preventDefault();e.stopPropagation();history.pushState(null,'',a.getAttribute('href'));window.drawReports();}},true);document.addEventListener('submit',e=>{const f=e.target;if(new URL(f.action).pathname==='/reports'){e.preventDefault();history.pushState(null,'','/reports?'+new URLSearchParams(new FormData(f)));window.drawReports();}},true);window.drawReports();`,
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
          name: "reports-router",
          setup(b) {
            b.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "reports-test",
            }));
            b.onLoad({ filter: /.*/, namespace: "reports-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.drawReports?.()}});export const notFound=()=>{throw Error('Not found')};",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page, role = "owner", view = "sales") {
  const f = reportFixture();
  f.sale();
  f.post({
    type: "product",
    id: f.productId,
    name: "Tahu Bakso",
    unit: "Biji",
    price: 3000,
  });
  f.pay("motor", 20000);
  f.pay("motor", 21000, f.middle);
  f.pay("belanja", 66000, f.middle, f.middle);
  f.pay("mama-titik", 50000, f.middle, f.middle);
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/reports?**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="page-content"><div id="root"></div></main></body></html>`,
    }),
  );
  await page.route("**/api/reports?**", (route) => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams),
      filter = applicableFilter(q.view, parseFilter(q, f.end));
    const csv =
      q.view === "recurring"
        ? recurringReportCsv(f.state, filter, q.section, q.q)
        : salesReportCsv(f.state, report(f.state, filter).sales);
    return route.fulfill({
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=laporan.csv",
      },
      body: toCsv(csv.headers, csv.rows),
    });
  });
  await page.goto(`/reports?view=${view}&from=${f.start}&to=${f.end}`);
  await page.evaluate((value) => Object.assign(window, { reports: value }), {
    state: f.state,
    date: f.end,
    role,
  });
  await page.addScriptTag({ content: script });
  return f;
}
const visibleRows = (page: Page) =>
  page.locator(".table-scroll tbody tr:visible,.table-mobile-row:visible");
for (const width of [1280, 390])
  test(`laporan penjualan dan tanggungan berfungsi pada ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page);
    await expect(
      page.getByRole("columnheader", {
        name: "Harga setoran / unit",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("columnheader", { name: "HPP", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Biaya tidak dirinci", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("cell", { name: "Rp2.200", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Tanggungan", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Pembayaran tanggungan", exact: true }),
    ).toBeVisible();
    await expect(visibleRows(page)).toHaveCount(4);
    await expect(
      page.locator(".summary-card").filter({ hasText: "Total pembayaran" }),
    ).toContainText("Rp157.000");
    await expect(
      visibleRows(page).filter({ hasText: "MAMA TITIK" }),
    ).toContainText("Potongan setoran");
    await page.getByLabel("Tanggal mulai", { exact: true }).fill(f.middle);
    await page.getByLabel("Tanggal akhir", { exact: true }).fill(f.middle);
    await page.getByRole("button", { name: "Terapkan", exact: true }).click();
    await expect(visibleRows(page)).toHaveCount(3);
    await expect(
      page.locator(".summary-card").filter({ hasText: "Pembayaran tunai" }),
    ).toContainText("Rp87.000");
    await expect(
      page.locator(".summary-card").filter({ hasText: "Total pembayaran" }),
    ).toContainText("Rp137.000");
    await page
      .getByRole("searchbox", {
        name: "Cari pembayaran tanggungan",
        exact: true,
      })
      .fill("motor");
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await expect(visibleRows(page)).toHaveCount(1);
    await expect(visibleRows(page)).toContainText("Rp21.000");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Ekspor CSV", exact: true }).click();
    const download = await downloadPromise,
      csv = readFileSync((await download.path())!, "utf8");
    expect(csv.trim().split("\r\n")).toHaveLength(2);
    expect(csv).toContain('"21000"');
    expect(csv).not.toContain('"66000"');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
test("status jadwal historis dan CSV tidak dipengaruhi pembayaran di hari berikutnya", async ({
  page,
}) => {
  const f = await mount(page, "owner", "recurring");
  await page.getByLabel("Tanggal mulai", { exact: true }).fill(f.start);
  await page.getByLabel("Tanggal akhir", { exact: true }).fill(f.start);
  await page
    .getByLabel("Isi laporan tanggungan", { exact: true })
    .selectOption("schedule");
  await page.getByRole("button", { name: "Terapkan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Jadwal tanggungan", exact: true }),
  ).toBeVisible();
  const motor = visibleRows(page).filter({ hasText: "CICILAN KREDIT MOTOR" });
  await expect(motor).toContainText("Terbayar sebagian");
  await expect(motor).toContainText("Rp21.000");
  await page
    .getByRole("searchbox", { name: "Cari jadwal tanggungan", exact: true })
    .fill("motor");
  await page.getByRole("button", { name: "Cari", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Ekspor CSV", exact: true }).click();
  const csv = readFileSync((await (await downloadPromise).path())!, "utf8");
  expect(csv).toContain('"41000","20000","21000","Terbayar sebagian"');
});
test("operator tidak melihat tab atau isi laporan tanggungan", async ({
  page,
}) => {
  await mount(page, "operator");
  await expect(
    page.getByRole("link", { name: "Tanggungan", exact: true }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    history.pushState(null, "", "/reports?view=recurring");
    (window as unknown as { drawReports: () => void }).drawReports();
  });
  await expect(
    page.getByRole("heading", { name: "Akses khusus pemilik", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pembayaran tanggungan", exact: true }),
  ).toHaveCount(0);
});
