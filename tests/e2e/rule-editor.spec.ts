import { test, expect, type Page } from "@playwright/test";
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor, type State } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";
import { stampRuleCommand } from "../../src/features/recurring/rule-input";

// Isolated UI tests: the browser renders the production editor and the request
// handler runs the real domain engine in memory. No Supabase writes or app
// authentication bypass are introduced.
let editorScript: string;
test.beforeAll(() => {
  editorScript = buildSync({
    stdin: {
      contents: `
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import * as Dialog from '@radix-ui/react-dialog';
  import {RuleEditor} from './src/features/recurring/rule-editor';
  const {state,initial}=window.ruleFixture;
  createRoot(document.getElementById('editor-root')).render(
    <Dialog.Root open><Dialog.Portal><Dialog.Overlay className="dialog-overlay"/><Dialog.Content className="dialog-content rule-dialog" aria-describedby="rule-description"><RuleEditor state={state} initial={initial} onClose={()=>{}}/></Dialog.Content></Dialog.Portal></Dialog.Root>
  );`,
      resolveDir: process.cwd(),
      loader: "tsx",
    },
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"development"' },
  }).outputFiles[0].text;
});

async function mount(page: Page, withHistory = false) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = execute(
    emptyState(actor.businessId),
    { type: "recurringImport", date: today(), key: randomUUID() },
    actor,
  ).state;
  const rule = state.recurringRules.find((r) =>
    r.code.endsWith("-pkk-seduri"),
  )!;
  if (withHistory)
    state.recurringCharges.push({
      id: randomUUID(),
      ruleId: rule.id,
      date: today(),
      name: rule.name,
      amount: 30000,
      method: "cash",
    });
  const commands: Record<string, unknown>[] = [];
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/rule-editor-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><style>${css}</style></head><body><div id="editor-root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    const command = route.request().postDataJSON();
    commands.push(command);
    try {
      const result = execute(
        state,
        stampRuleCommand(command, state.operations, today()),
        actor,
      );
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
  await page.goto("/rule-editor-preview");
  await page.evaluate(
    ({ state, initial }) => {
      Object.assign(window, { ruleFixture: { state, initial } });
    },
    { state, initial: rule },
  );
  await page.addScriptTag({ content: editorScript });
  await expect(page.getByRole("dialog")).toBeVisible();
  return {
    commands,
    rule,
    get state(): State {
      return state;
    },
  };
}

test("daily settings have four fields, can start in the future and save with today's posting date", async ({
  page,
}) => {
  const f = await mount(page),
    dialog = page.getByRole("dialog"),
    future = addDays(today(), 2);
  await expect(dialog.locator("input:visible,select:visible")).toHaveCount(4);
  await expect(
    dialog.getByLabel("Tanggal pencatatan", { exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByLabel("Nominal per pembayaran (Rp)", { exact: true }),
  ).toHaveValue("30000");
  await dialog.getByLabel("Mulai berlaku", { exact: true }).fill(future);
  await page.screenshot({
    path: "test-results/rule-settings-desktop.png",
    animations: "disabled",
  });
  await dialog.getByRole("button", { name: "Cek ulang", exact: true }).click();
  expect(f.commands).toHaveLength(0);
  await expect(
    dialog.getByRole("heading", { name: "Cek pengaturan", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Pengaturan tersimpan", exact: true }),
  ).toBeVisible();
  expect(f.commands[0]).toMatchObject({
    date: today(),
    effectiveFrom: future,
    frequency: "daily",
    amount: 30000,
  });
  expect(
    f.state.recurringRules.find((r) => r.id === f.rule.id)?.effectiveFrom,
  ).toBe(future);
  expect(f.state.ledger).toHaveLength(0);
  expect(f.state.recurringPayments).toHaveLength(0);
});

test("schedule-dependent fields and monthly end-of-month are clear on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await mount(page),
    dialog = page.getByRole("dialog");
  const frequency = dialog.getByLabel("Jadwal pembayaran", { exact: true });
  await frequency.selectOption("weekly");
  await expect(
    dialog.getByLabel("Hari pembayaran", { exact: true }),
  ).toBeVisible();
  await frequency.selectOption("fortnightly");
  await expect(
    dialog.getByLabel("Hari pembayaran", { exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByLabel("Pembayaran pertama", { exact: true }),
  ).toBeVisible();
  await frequency.selectOption("interval");
  await expect(
    dialog.getByLabel("Berulang setiap (hari)", { exact: true }),
  ).toBeVisible();
  await frequency.selectOption("monthly");
  await dialog
    .getByLabel("Tanggal pembayaran", { exact: true })
    .selectOption("last");
  await expect(
    dialog.getByLabel("Berulang setiap (hari)", { exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "test-results/rule-settings-mobile.png",
    animations: "disabled",
  });
  await dialog.getByRole("button", { name: "Cek ulang", exact: true }).click();
  await dialog.getByRole("button", { name: "Simpan", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "Pengaturan tersimpan", exact: true }),
  ).toBeVisible();
  expect(f.commands[0]).toMatchObject({
    frequency: "monthly",
    monthEnd: true,
    anchorDate: "",
  });
  expect(f.commands[0]).not.toHaveProperty("weekday");
});

test("a used start date stays locked while amount and schedule remain editable", async ({
  page,
}) => {
  await mount(page, true);
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByLabel("Mulai berlaku", { exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByLabel("Nominal per pembayaran (Rp)", { exact: true }),
  ).toBeEnabled();
  await expect(
    dialog.getByLabel("Jadwal pembayaran", { exact: true }),
  ).toBeEnabled();
});
