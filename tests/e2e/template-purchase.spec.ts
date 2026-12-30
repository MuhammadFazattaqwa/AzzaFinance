import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";
import {
  ownerCatalogTargets,
  catalogCommand,
} from "../../src/features/production/owner-catalog";

test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {SavedTemplatePurchase} from './src/features/materials/template-purchase-button';import {EstimateEditor} from './src/features/production/estimate-editor';const {state,calculator}=window.purchaseFixture;createRoot(document.getElementById('root')).render(calculator?<EstimateEditor saved={state.drafts} purchaseState={state}/>:<SavedTemplatePurchase state={state}/>);`,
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
          name: "purchase-test-router",
          setup(builder) {
            builder.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "navigation",
              namespace: "purchase-test",
            }));
            builder.onLoad(
              { filter: /.*/, namespace: "purchase-test" },
              () => ({
                contents: "export const useRouter=()=>({refresh(){}});",
                loader: "js",
              }),
            );
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
for (const calculator of [false, true])
  test(
    calculator
      ? "calculator uses current unsaved material quantities"
      : "saved template opens an editable daily purchase and posts it once",
    async ({ page }) => {
      const actor: Actor = {
        id: randomUUID(),
        businessId: randomUUID(),
        role: "owner",
      };
      let state = emptyState(actor.businessId);
      for (const target of ownerCatalogTargets()) {
        const command = catalogCommand(state, target, today());
        if (command) state = execute(state, command, actor).state;
      }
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
      const drafts = structuredClone(state.drafts);
      const css = readFileSync("src/styles/globals.css", "utf8").replace(
        /^@import[^;]*;\s*/gm,
        "",
      );
      await page.route("**/template-purchase-preview", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="page-content"><div id="root"></div></main></body></html>`,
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
      await page.goto("/template-purchase-preview");
      await page.evaluate(
        (fixture) => Object.assign(window, { purchaseFixture: fixture }),
        { state, calculator },
      );
      await page.addScriptTag({ content: script });
      if (calculator)
        await page.getByLabel("Bahan 1 dibeli", { exact: true }).fill("200");
      await page
        .getByRole("button", {
          name: calculator
            ? "Gunakan untuk pembelian"
            : "Pembelian dari template",
          exact: true,
        })
        .click();
      const dialog = page.getByRole("dialog"),
        rows = dialog.locator(".line-item");
      await expect(
        dialog.getByRole("heading", { name: "Catat pembelian bahan" }),
      ).toBeVisible();
      await expect(rows).toHaveCount(9);
      await expect(
        rows.nth(0).getByLabel("Jumlah dibeli", { exact: true }),
      ).toHaveValue(calculator ? "200" : "150");
      await expect(
        rows.nth(0).getByLabel("Total biaya baris (Rp)", { exact: true }),
      ).toHaveValue(calculator ? "250000" : "187500");
      expect(state.purchases).toHaveLength(0);
      expect(state.drafts).toEqual(drafts);
      if (calculator) return;
      await rows
        .nth(0)
        .getByLabel("Jumlah dibeli", { exact: true })
        .fill("100");
      await rows
        .nth(0)
        .getByLabel("Total biaya baris (Rp)", { exact: true })
        .fill("125000");
      await expect(
        dialog.getByLabel("Nama pemasok", { exact: true }),
      ).toHaveCount(0);
      await dialog
        .getByLabel("Akun pembayaran (untuk tunai)", { exact: true })
        .selectOption(account.sourceId);
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      await dialog
        .getByRole("button", { name: "Cek ulang", exact: true })
        .click();
      await expect(dialog.locator(".review-panel")).toContainText("Rp815.000");
      expect(state.purchases).toHaveLength(0);
      await dialog.getByRole("button", { name: "Simpan", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Pencatatan berhasil" }),
      ).toBeVisible();
      expect(state.purchases).toHaveLength(1);
      expect(state.purchases[0].total).toBe(815000);
      expect(state.materials[0]).toMatchObject({ qty: "0", value: 0 });
      expect(state.purchases[0].dailyOnly).toBe(true);
      expect(state.movements).toEqual([]);
      expect(
        state.ledger.filter((entry) => entry.category === "purchase"),
      ).toMatchObject([{ amount: -815000 }]);
      expect(state.drafts).toEqual(drafts);
      expect(state.lots).toEqual([]);
    },
  );
