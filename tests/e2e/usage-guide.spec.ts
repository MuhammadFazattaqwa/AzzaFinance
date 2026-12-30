import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";

// Exercise the real navigation and guide components in isolation. The router
// hook supplies a UI context only; no application authentication is bypassed.
test.use({ screenshot: "off" });
let script: string;
test.beforeAll(async () => {
  script = (
    await build({
      stdin: {
        contents: `import React from 'react';import {createRoot} from 'react-dom/client';import {AppShell} from './src/components/layout/app-shell';import {UsageGuide} from './src/features/guide/usage-guide';const role=window.guideRole;createRoot(document.getElementById('root')).render(<AppShell businessName="Usaha pengujian" role={role} pending={0}>{location.pathname==='/guide'?<UsageGuide role={role}/>:<h1>Ruang kerja pengujian</h1>}</AppShell>);`,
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
          name: "isolated-navigation-context",
          setup(build) {
            build.onResolve({ filter: /^next\/navigation$/ }, () => ({
              path: "navigation-context",
              namespace: "guide-test",
            }));
            build.onLoad({ filter: /.*/, namespace: "guide-test" }, () => ({
              contents:
                "export const usePathname=()=>location.pathname;export const useRouter=()=>({refresh(){},replace(url){location.assign(url)}});",
              loader: "js",
            }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
});

for (const role of ["owner", "operator"] as const)
  test(`${role} can open the usage guide and follow the daily workflow`, async ({
    page,
  }) => {
    const css = readFileSync("src/styles/globals.css", "utf8").replace(
      /^@import[^;]*;\s*/gm,
      "",
    );
    const html = `<!doctype html><html lang="id"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.guideRole=${JSON.stringify(role)}</script></body></html>`;
    await page.route("**/usage-guide-preview", (r) =>
      r.fulfill({ contentType: "text/html", body: html }),
    );
    await page.route("**/guide", (r) =>
      r.fulfill({ contentType: "text/html", body: html }),
    );
    await page.setViewportSize({
      width: role === "owner" ? 1280 : 390,
      height: 900,
    });
    await page.goto("/usage-guide-preview");
    await page.addScriptTag({ content: script });
    const entry =
      role === "owner"
        ? page.locator(".sidebar .help-link")
        : page
            .locator(".mobile-header-actions")
            .getByRole("link", { name: "Panduan penggunaan" });
    await expect(entry).toHaveAttribute("href", "/guide");
    await entry.click();
    await expect(page).toHaveURL(/\/guide$/);
    await page.addScriptTag({ content: script });
    await expect(
      page.getByRole("heading", { name: "Panduan penggunaan", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Buka Bahan baku", exact: true }),
    ).toHaveAttribute("href", "/materials");
    await page.locator("#produksi summary").click();
    await expect(
      page.getByRole("link", { name: "Buka Produksi", exact: true }),
    ).toBeVisible();
    await expect(page.locator("#produksi")).toContainText(
      "target 300 Tahu Bakso",
    );
    await page.locator("#kirim summary").click();
    await expect(
      page.getByRole("link", { name: "Buka Distribusi", exact: true }),
    ).toHaveAttribute("href", "/distribution");
    await page.locator("#setoran summary").click();
    await expect(page.locator("#setoran")).toContainText("Rp7.800");
    await expect(page.locator("#setoran")).toContainText(
      "tanpa centang atau mengisi tanggal",
    );
    await expect(
      page.getByRole("link", { name: "Buka Setoran & retur", exact: true }),
    ).toHaveAttribute("href", "/settlements");
    if (role === "owner") {
      await page.locator("#tanggungan summary").click();
      await expect(
        page.getByRole("link", { name: "Buka Tanggungan rutin", exact: true }),
      ).toHaveAttribute("href", "/finance/recurring");
    } else {
      await expect(
        page.locator(".usage-guide a[href='/settings']"),
      ).toHaveCount(0);
      await expect(page.locator("#tanggungan")).toHaveCount(0);
    }
    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    // The tablet rail previously hid the only help link.
    await page.setViewportSize({ width: 768, height: 900 });
    await expect(page.locator(".sidebar .help-link")).toBeVisible();
  });
