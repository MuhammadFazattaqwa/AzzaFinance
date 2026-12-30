import { test, expect } from "@playwright/test";
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { openingCorrectionInput } from "../../src/features/materials/opening-correction";

test.use({ screenshot: "off" });
test("owner reviews and saves an opening correction with preserved history", async ({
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
      { date: today(), key: randomUUID(), ...command },
      actor,
    );
    state = result.state;
    return result.sourceId;
  };
  const material = post({ type: "material", name: "Tahu Putih", unit: "unit" });
  const opening = post({
    type: "openingMaterial",
    date: addDays(today(), -1),
    materialId: material,
    qty: "140",
    value: 175000,
    reason: "Hitungan awal",
  });
  const original = structuredClone(state.movements[0]);
  const script = buildSync({
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';import * as Dialog from '@radix-ui/react-dialog';import {CommandEditor} from './src/components/forms/command-form';const fixture=window.openingFixture;createRoot(document.getElementById('root')).render(<Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content" aria-describedby="command-description"><CommandEditor kind="correctOpeningMaterial" state={fixture.state} initial={fixture.initial} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>);`,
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
  await page.route("**/opening-correction-preview", (route) =>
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
  await page.goto("/opening-correction-preview");
  await page.evaluate(
    (fixture) => Object.assign(window, { openingFixture: fixture }),
    { state, initial: openingCorrectionInput(state, opening) },
  );
  await page.addScriptTag({ content: script });
  await expect(
    page.getByRole("heading", { name: "Koreksi stok awal bahan" }),
  ).toBeVisible();
  await page
    .getByLabel("Tanggal stok awal yang benar", { exact: true })
    .fill(addDays(today(), -2));
  await page
    .getByLabel("Jumlah stok yang benar (unit)", { exact: true })
    .fill("150");
  await page
    .getByLabel("Total nilai stok yang benar (Rp)", { exact: true })
    .fill("187500");
  await page
    .getByLabel("Alasan koreksi", { exact: true })
    .fill("Jumlah stok awal seharusnya 150 unit");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await expect(page.locator(".review-panel")).toContainText("150");
  await page.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Pencatatan berhasil" }),
  ).toBeVisible();
  expect(state.materials[0]).toMatchObject({ qty: "150", value: 187500 });
  expect(state.movements[0]).toEqual(original);
  expect(state.movements).toHaveLength(3);
  expect(state.ledger).toEqual([]);
  expect(state.operations.at(-1)?.openingCorrection?.sourceId).toBe(opening);
  expect(state.operations.at(-1)?.openingCorrection?.openingDate).toBe(
    addDays(today(), -2),
  );
  expect(state.movements.at(-1)?.date).toBe(addDays(today(), -2));
});
