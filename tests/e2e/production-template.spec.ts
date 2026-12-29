import { test, expect } from "@playwright/test";
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
import { ownerProductionTemplate } from "../../src/features/production/owner-catalog";

test("opens and updates the saved production template on desktop and mobile", async ({
  page,
}) => {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  const initial = execute(
    emptyState(actor.businessId),
    {
      type: "draft",
      kind: "productionEstimate",
      payload: ownerProductionTemplate(),
      date: today(),
      key: randomUUID(),
    },
    actor,
  );
  let state = initial.state;
  const script = buildSync({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {EstimateEditor} from './src/features/production/estimate-editor';createRoot(document.getElementById('root')).render(<EstimateEditor saved={window.savedTemplates}/>);`,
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
  await page.route("**/production-template-preview", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="main-content"><div id="root"></div></main></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (r) => {
    const result = execute(state, r.request().postDataJSON(), actor);
    state = result.state;
    await r.fulfill({
      json: { sourceId: result.sourceId, revision: state.revision },
    });
  });
  await page.goto("/production-template-preview");
  await page.evaluate(
    (saved) => Object.assign(window, { savedTemplates: saved }),
    state.drafts,
  );
  await page.addScriptTag({ content: script });
  await expect(page.getByLabel("Buka template tersimpan")).toHaveValue(
    initial.sourceId,
  );
  await expect(page.getByLabel("Produk 4 nama")).toHaveValue(
    "Tahu Topping Biji",
  );
  await expect(page.getByLabel("Produk 4 harga")).toHaveValue("1800");
  await expect(page.getByLabel("Bahan 9 nama")).toHaveValue("Cabai");
  await page.getByLabel("Produk 1 jumlah").fill("310");
  await page
    .getByRole("button", { name: "Simpan template", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Template produksi tersimpan",
  );
  expect(state.drafts).toHaveLength(1);
  expect(state.drafts[0].id).toBe(initial.sourceId);
  expect((state.drafts[0].payload.products as { qty: number }[])[0].qty).toBe(
    310,
  );
  expect(state.ledger).toEqual([]);
  expect(state.movements).toEqual([]);
  for (const width of [1280, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByLabel("Produk 4 nama")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.screenshot({
    path: test.info().outputPath("production-template-mobile.png"),
    fullPage: true,
  });
});
