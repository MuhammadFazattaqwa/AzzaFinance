import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
import { ownerProductionTemplate } from "../../src/features/production/owner-catalog";

test.use({ screenshot: "off" });
test("an empty material master can be prepared from the template before purchase", async ({
  page,
}) => {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = execute(
    emptyState(actor.businessId),
    {
      type: "draft",
      kind: "productionEstimate",
      date: today(),
      key: randomUUID(),
      payload: ownerProductionTemplate(),
    },
    actor,
  ).state;
  const account = execute(
    state,
    {
      type: "account",
      date: today(),
      key: randomUUID(),
      name: "Kas uji",
      kind: "cash",
      opening: 1000000,
      protected: false,
    },
    actor,
  );
  state = account.state;
  const script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {SavedTemplatePurchase} from './src/features/materials/template-purchase-button';const root=createRoot(document.getElementById('root'));window.renderMaterialSetup=()=>root.render(<SavedTemplatePurchase state={window.setupState}/>);window.renderMaterialSetup();`,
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
          name: "setup-router",
          setup(builder) {
            builder.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "router",
              namespace: "setup-test",
            }));
            builder.onLoad({ filter: /.*/, namespace: "setup-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.renderMaterialSetup()}});",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/template-material-setup-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="page-content"><div id="root"></div></main></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const result = execute(state, route.request().postDataJSON(), actor);
      state = result.state;
      await page.evaluate(
        (s) => Object.assign(window, { setupState: s }),
        state,
      );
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
  await page.goto("/template-material-setup-preview");
  await page.evaluate((s) => Object.assign(window, { setupState: s }), state);
  await page.addScriptTag({ content: script });
  await page
    .getByRole("button", { name: "Pembelian dari template", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Daftarkan bahan dari template" }),
  ).toBeVisible();
  const units = page
    .getByRole("dialog")
    .getByLabel("Satuan stok", { exact: true });
  await expect(units).toHaveCount(9);
  await units.first().fill("biji");
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(state.materials).toHaveLength(9);
  expect(state.materials.every((m) => m.qty === "0" && m.value === 0)).toBe(
    true,
  );
  expect(state.purchases).toHaveLength(0);
  await page.getByRole("button", { name: "Selesai", exact: true }).click();
  await page
    .getByRole("button", { name: "Pembelian dari template", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Catat pembelian bahan" }),
  ).toBeVisible();
  const selectors = dialog.getByLabel("Bahan", { exact: true });
  await expect(selectors).toHaveCount(9);
  for (let index = 0; index < 9; index++)
    await expect(selectors.nth(index)).not.toHaveValue("");
  await expect(dialog.getByLabel("Nama pemasok", { exact: true })).toHaveCount(
    0,
  );
  await dialog
    .getByLabel("Akun pembayaran (untuk tunai)", { exact: true })
    .selectOption(account.sourceId);
  await dialog.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await dialog.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(state.purchases).toHaveLength(1);
  expect(state.materials[0]).toMatchObject({
    unit: "biji",
    qty: "150",
    value: 187500,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
