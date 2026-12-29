import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://127.0.0.1:3100",
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    launchOptions: { executablePath: process.env.AZZA_BROWSER_PATH },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer:
    process.env.AZZA_UI_ONLY === "true"
      ? undefined
      : {
          command: `node node_modules/next/dist/bin/next ${process.env.AZZA_E2E_PRODUCTION === "true" ? "start" : "dev"} --hostname 127.0.0.1 --port 3100`,
          url: "http://127.0.0.1:3100/login",
          reuseExistingServer: false,
          timeout: 120000,
        },
});
