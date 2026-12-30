import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { ownerProductionTemplate } from "../../src/features/production/owner-catalog";

test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {MaterialPurchases} from './src/features/materials/material-purchases';createRoot(document.getElementById('root')).render(<MaterialPurchases state={window.inventoryFixture.state} query={window.inventoryFixture.query}/>);`,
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
          name: "inventory-test-context",
          setup(builder) {
            builder.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "navigation",
              namespace: "inventory-test",
            }));
            builder.onLoad(
              { filter: /.*/, namespace: "inventory-test" },
              () => ({
                contents:
                  "export const useRouter=()=>({refresh(){window.materialRefreshes=(window.materialRefreshes??0)+1}});",
                loader: "js",
              }),
            );
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
test.beforeEach(async ({ page }) => {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  for (const material of ownerProductionTemplate().materials) {
    const result = execute(
      state,
      {
        type: "material",
        date: today(),
        key: randomUUID(),
        name: material.name,
        unit: "unit",
        referencePrice:
          material.name === "LPG" ? 1_000_000_000_000 : material.price,
      },
      actor,
    );
    state = result.state;
  }
  state = execute(
    state,
    {
      type: "openingMaterial",
      date: today(),
      key: randomUUID(),
      materialId: state.materials[0].id,
      qty: "140",
      value: 175000,
      reason: "Stok uji di memori",
    },
    actor,
  ).state;
  const account = execute(
    state,
    {
      type: "account",
      date: addDays(today(), -2),
      key: randomUUID(),
      name: "Kas uji",
      kind: "cash",
      protected: false,
      opening: 1000000,
    },
    actor,
  );
  state = account.state;
  for (const [date, qty, amount] of [
    [addDays(today(), -1), "30", 37500],
    [today(), "140", 175000],
  ] as const)
    state = execute(
      state,
      {
        type: "purchase",
        dailyOnly: true,
        date,
        key: randomUUID(),
        accountId: account.sourceId,
        credit: false,
        dueDate: "",
        lines: [{ materialId: state.materials[0].id, qty, amount }],
      },
      actor,
    ).state;
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/materials*", (route) => {
    const url = new URL(route.request().url()),
      query = Object.fromEntries(url.searchParams);
    return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="app-shell"><div class="main-column"><main class="page-content"><div id="root"></div></main></div></div><script>window.inventoryFixture=${JSON.stringify({ state, query })}</script><script>${script.replaceAll("</script", "<\\/script")}</script></body></html>`,
    });
  });
  await page.goto("/materials-preview");
  await expect(
    page.getByRole("heading", { name: "Belanja bahan", exact: true }),
  ).toBeVisible();
});

test("daily purchase totals align and rows remain compact on desktop", async ({
  page,
}) => {
  for (const width of [1600, 1280, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const table = page.getByRole("table");
    await expect(table).toBeVisible();
    await expect(table.locator("thead th")).toHaveCount(5);
    const alignment = await table.evaluate((element) => {
      const headers = [...element.querySelectorAll("th")],
        row = element.querySelector("tbody tr")!;
      return [2, 3].map((index) => {
        const header = headers[index],
          cell = row.children[index] as HTMLElement;
        const range = document.createRange();
        range.selectNodeContents(header);
        return {
          header: getComputedStyle(header).textAlign,
          cell: getComputedStyle(cell).textAlign,
          edgeDelta: Math.abs(
            range.getBoundingClientRect().right -
              cell.querySelector(".money")!.getBoundingClientRect().right,
          ),
        };
      });
    });
    for (const result of alignment) {
      expect(result.header).toBe("right");
      expect(result.cell).toBe("right");
      expect(result.edgeDelta).toBeLessThan(1.5);
    }
    const first = table.locator("tbody tr").first();
    expect((await first.boundingBox())!.height).toBeLessThanOrEqual(50);
    await expect(first.locator("td").nth(1)).toContainText("140");
    await expect(first.locator("td").nth(1)).toContainText("unit");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
test("mobile daily purchases preserve amounts, filtering and the edit workflow", async ({
  page,
}) => {
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("table")).toHaveCount(0);
    const article = page.getByRole("article", {
      name: "Tahu Putih",
      exact: true,
    });
    await expect(article).toBeVisible();
    const amounts = await article.locator("dd").allTextContents();
    expect(amounts.map((text) => text.replace(/\s/g, ""))).toEqual([
      "Rp175.000",
      "Rp1.250",
    ]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByLabel("Cari belanja bahan").fill("Tahu Putih");
  await page.getByRole("button", { name: "Cari", exact: true }).click();
  await expect(page).toHaveURL(/\/materials\?.*q=Tahu\+Putih/);
  await expect(page.getByRole("article")).toHaveCount(1);
  const article = page.getByRole("article", {
    name: "Tahu Putih",
    exact: true,
  });
  await article.getByRole("button", { name: "Ubah", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Ubah bahan baku" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Nama bahan", { exact: true })).toHaveValue(
    "Tahu Putih",
  );
  await expect(
    dialog.getByLabel("Harga acuan per unit (Rp)", { exact: true }),
  ).toHaveValue("1250");
});

test("a new date starts at zero and earlier daily history remains available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page
    .getByLabel("Tanggal belanja", { exact: true })
    .fill(addDays(today(), 1));
  await page.getByRole("button", { name: "Tampilkan", exact: true }).click();
  let article = page.getByRole("article", { name: "Tahu Putih", exact: true });
  await expect(article.locator(".inventory-stock")).toContainText("0");
  await expect(article.locator("dd").first()).toHaveText("Rp0");
  await page
    .getByLabel("Tanggal belanja", { exact: true })
    .fill(addDays(today(), -1));
  await page.getByRole("button", { name: "Tampilkan", exact: true }).click();
  article = page.getByRole("article", { name: "Tahu Putih", exact: true });
  await expect(article.locator(".inventory-stock")).toContainText("30");
  await expect(article.locator("dd").first()).toHaveText("Rp37.500");
  await page.getByLabel("Tanggal belanja", { exact: true }).fill(today());
  await page.getByRole("button", { name: "Tampilkan", exact: true }).click();
  await expect(
    page
      .getByRole("article", { name: "Tahu Putih", exact: true })
      .locator(".inventory-stock"),
  ).toContainText("140");
});

test("the current-day view asks for fresh data after midnight while a selected historical date stays fixed", async ({
  page,
}) => {
  await page.clock.setFixedTime(
    new Date(`${addDays(today(), 1)}T01:00:00+07:00`),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { materialRefreshes?: number })
            .materialRefreshes ?? 0,
      ),
    )
    .toBeGreaterThan(0);
  await page.goto(`/materials?date=${addDays(today(), -1)}`);
  await page.clock.setFixedTime(
    new Date(`${addDays(today(), 2)}T01:00:00+07:00`),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { materialRefreshes?: number })
          .materialRefreshes ?? 0,
    ),
  ).toBe(0);
});
