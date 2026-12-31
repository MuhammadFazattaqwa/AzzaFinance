import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today } from "../../src/lib/formatting";

test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {RecurringPage} from './src/features/recurring/recurring-page';const root=createRoot(document.getElementById('root'));window.refreshRecurring=()=>root.render(<RecurringPage state={window.menuState} date={window.menuDate}/>);window.refreshRecurring();`,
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
              namespace: "menu-test",
            }));
            build.onLoad({ filter: /.*/, namespace: "menu-test" }, () => ({
              contents:
                "export const useRouter=()=>({refresh(){window.refreshRecurring?.()}});",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});
async function mount(page: Page, funded = false) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  for (const type of ["recurringImport", "recurringDebtSync"])
    state = execute(
      state,
      { type, date: today(), key: randomUUID() },
      actor,
    ).state;
  if (funded)
    state = execute(
      state,
      {
        type: "account",
        key: randomUUID(),
        date: today(),
        name: "DANA SETORAN",
        kind: "cash",
        protected: false,
        opening: 200000,
      },
      actor,
    ).state;
  const css = readFileSync("src/styles/globals.css", "utf8").replace(
    /^@import[^;]*;\s*/gm,
    "",
  );
  await page.route("**/recurring-menu-preview", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div></body></html>`,
    }),
  );
  await page.route("**/api/commands", async (route) => {
    try {
      const result = execute(state, route.request().postDataJSON(), actor);
      state = result.state;
      await page.evaluate(
        (s) => Object.assign(window, { menuState: s }),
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
  await page.goto("/recurring-menu-preview");
  await page.evaluate((fixture) => Object.assign(window, fixture), {
    menuState: state,
    menuDate: today(),
  });
  await page.addScriptTag({ content: script });
  return {
    get state() {
      return state;
    },
  };
}
for (const width of [1280, 390])
  test(`menus close after edit, outside click and Escape at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const f = await mount(page),
      arisan = page.getByRole("button", {
        name: "Pengaturan ARISAN",
        exact: true,
      }),
      belanja = page.getByRole("button", {
        name: "Pengaturan BELANJA",
        exact: true,
      });
    await arisan.click();
    const bounds = await page
      .getByRole("group", { name: "Pengaturan ARISAN", exact: true })
      .boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await belanja.click();
    await expect(arisan).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".action-menu-content:visible")).toHaveCount(1);
    await page
      .getByRole("heading", { name: "Tanggungan rutin", exact: true })
      .click();
    await expect(page.locator(".action-menu-content:visible")).toHaveCount(0);
    await belanja.click();
    await page.keyboard.press("Escape");
    await expect(belanja).toBeFocused();
    await expect(belanja).toHaveAttribute("aria-expanded", "false");
    await arisan.click();
    await page
      .getByRole("group", { name: "Pengaturan ARISAN", exact: true })
      .getByRole("button", { name: "Ubah", exact: true })
      .click();
    await expect(page.locator(".action-menu-content:visible")).toHaveCount(0);
    await page.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(arisan).toBeFocused();
    await arisan.click();
    await page
      .getByRole("group", { name: "Pengaturan ARISAN", exact: true })
      .getByRole("button", { name: "Ubah", exact: true })
      .click();
    await page
      .getByLabel("Nominal per pembayaran (Rp)", { exact: true })
      .fill("120000");
    await page.getByRole("button", { name: "Cek ulang", exact: true }).click();
    await page.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Pengaturan tersimpan", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Selesai", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(arisan).toBeFocused();
    await expect(page.locator(".action-menu-content:visible")).toHaveCount(0);
    expect(
      f.state.recurringRules.find((rule) => rule.name === "ARISAN")?.amount,
    ).toBe(120000);
    expect(f.state.ledger).toEqual([]);
  });
test("a generic debt action also closes its menu and restores keyboard focus", async ({
  page,
}) => {
  await mount(page);
  const trigger = page.getByRole("button", {
    name: "Pengaturan PKK SEDURI",
    exact: true,
  });
  await trigger.click();
  await page
    .getByRole("group", { name: "Pengaturan PKK SEDURI", exact: true })
    .getByRole("button", { name: "Isi saldo utang", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".action-menu-content:visible")).toHaveCount(0);
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  await expect(trigger).toBeFocused();
  await expect(page.locator(".action-menu-content:visible")).toHaveCount(0);
});
test("payment changes from partial to a visible Terbayar status instead of a disabled Bayar button", async ({
  page,
}) => {
  const f = await mount(page, true),
    arisan = page.locator(".commitment-row").filter({
      has: page.getByRole("heading", { name: "ARISAN", exact: true }),
    });
  for (const amount of [40000, 70000]) {
    await arisan.getByRole("button", { name: "Bayar", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Nominal (Rp)", { exact: true })
      .fill(String(amount));
    await dialog
      .getByRole("button", { name: "Cek ulang", exact: true })
      .click();
    await dialog.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      dialog.getByRole("heading", {
        name: "Pembayaran tersimpan",
        exact: true,
      }),
    ).toBeVisible();
    await dialog
      .locator(".payment-success")
      .getByRole("button", { name: "Tutup", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
    if (amount === 40000) {
      await expect(arisan).toContainText("Terbayar sebagian");
      await expect(arisan).toContainText("Rp70.000");
    }
  }
  await expect(arisan.getByText("Terbayar", { exact: true })).toBeVisible();
  await expect(
    arisan.getByRole("button", { name: "Bayar", exact: true }),
  ).toHaveCount(0);
  expect(
    f.state.recurringPayments
      .filter(
        (p) =>
          p.ruleId ===
          f.state.recurringRules.find((r) => r.name === "ARISAN")!.id,
      )
      .reduce((n, p) => n + p.amount, 0),
  ).toBe(110000);
});

test("BELANJA can exceed its budget and record further spending with the correct paid status", async ({
  page,
}) => {
  const f = await mount(page, true),
    row = page.locator(".commitment-row").filter({
      has: page.getByRole("heading", { name: "BELANJA", exact: true }),
    });
  for (const [name, amount] of [
    ["Bayar", 66000],
    ["Tambah belanja", 10000],
  ] as const) {
    await row.getByRole("button", { name, exact: true }).click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Nominal (Rp)", { exact: true }).fill(String(amount));
    await d.getByRole("button", { name: "Cek ulang", exact: true }).click();
    await expect(d).toContainText("anggaran Rp50.000");
    await d.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      d.getByRole("heading", { name: "Pembayaran tersimpan", exact: true }),
    ).toBeVisible();
    await d
      .locator(".payment-success")
      .getByRole("button", { name: "Tutup", exact: true })
      .click();
    await expect(d).toHaveCount(0);
    await expect(row.getByText("Terbayar", { exact: true })).toBeVisible();
  }
  await expect(row).toContainText("Rp76.000");
  await expect(row).toContainText("Lebih Rp26.000");
  expect(
    f.state.recurringCharges.find(
      (c) =>
        c.ruleId ===
        f.state.recurringRules.find((r) => r.name === "BELANJA")!.id,
    )?.amount,
  ).toBe(50000);
  expect(f.state.ledger.reduce((n, e) => n + e.amount, 0)).toBe(124000);
  const saved = structuredClone(f.state);
  for (const width of [1700, 1280, 1100, 1024, 900, 768, 640, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await page.locator(".commitment-row").evaluateAll((rows) =>
      rows.flatMap((row) => {
        const boxes = [...row.children].map((node) => ({
            node,
            rect: node.getBoundingClientRect(),
          })),
          issues: string[] = [];
        const bounds = row.getBoundingClientRect();
        for (let i = 0; i < boxes.length; i++) {
          const { node, rect } = boxes[i];
          if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
            issues.push(`${node.className}: outside row`);
          for (let j = i + 1; j < boxes.length; j++) {
            const other = boxes[j];
            if (
              Math.min(rect.right, other.rect.right) -
                Math.max(rect.left, other.rect.left) >
                1 &&
              Math.min(rect.bottom, other.rect.bottom) -
                Math.max(rect.top, other.rect.top) >
                1
            )
              issues.push(
                `${node.className}: overlaps ${other.node.className}`,
              );
          }
        }
        for (const node of row.querySelectorAll<HTMLElement>(
          ".commitment-actions > .button,.action-menu-trigger,.commitment-budget span",
        )) {
          const rect = node.getBoundingClientRect(),
            parent = node
              .closest(".commitment-actions,.commitment-name")!
              .getBoundingClientRect();
          if (
            rect.left < parent.left - 1 ||
            rect.right > parent.right + 1 ||
            node.scrollWidth > node.clientWidth + 1
          )
            issues.push(`${node.className}: clipped control or metadata`);
        }
        return issues;
      }),
    );
    expect(problems, `Layout at ${width}px`).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(f.state).toEqual(saved);
});
