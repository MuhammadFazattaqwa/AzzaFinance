import { test, expect } from "@playwright/test";

test("login is explicit about setup and offers only real authentication", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Selamat datang kembali." }),
  ).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  if (
    await page
      .getByText("Supabase belum dikonfigurasi", { exact: true })
      .isVisible()
  )
    await expect(
      page.getByRole("button", { name: "Masuk ke ruang kerja", exact: true }),
    ).toHaveCount(0);
  else
    await expect(
      page.getByLabel("Alamat email", { exact: true }),
    ).toBeVisible();
  for (const width of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
  }
});

test("anonymous users cannot enter financial routes", async ({ page }) => {
  await page.goto("/finance/recurring");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/finance/debts");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/guide");
  await expect(page).toHaveURL(/\/login$/);
});

test("the removed authentication bypass cannot create a session", async ({
  request,
  baseURL,
}) => {
  const response = await request.post("/api/auth", {
    headers: { origin: baseURL! },
    data: { action: "demo", role: "owner" },
  });
  expect(response.status()).toBe(422);
  expect(response.headers()["set-cookie"]).toBeUndefined();
});

test("a configured owner has no fund planning menu", async ({ page }) => {
  test.skip(
    !process.env.AZZA_E2E_EMAIL || !process.env.AZZA_E2E_PASSWORD,
    "Memerlukan akun pengujian Supabase; tidak membuat transaksi keuangan.",
  );
  await page.goto("/login");
  await page
    .getByLabel("Alamat email", { exact: true })
    .fill(process.env.AZZA_E2E_EMAIL!);
  await page
    .getByLabel("Kata sandi", { exact: true })
    .fill(process.env.AZZA_E2E_PASSWORD!);
  await page
    .getByRole("button", { name: "Masuk ke ruang kerja", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(page.locator('a[href="/finance/plans"]')).toHaveCount(0);
  await page.goto("/finance/recurring");
  await expect(
    page.getByRole("heading", { name: "Tanggungan rutin", exact: true }),
  ).toBeVisible();
});
