import { serverDatabase } from "./supabase-env";
try {
  const db = serverDatabase();
  const checks = await Promise.all([
    db.from("businesses").select("id").limit(1),
    db.from("recurring_rules").select("id,debt_id").limit(1),
    db.from("debt_payments").select("id,recurring_payment_id").limit(1),
    db.from("customer_orders").select("id").limit(1),
    db.from("business_holidays").select("id").limit(1),
  ]);
  if (checks.some((r) => r.error))
    throw new Error(
      "Koneksi atau skema belum siap. Periksa key server dan jalankan seluruh migrasi terlebih dahulu.",
    );
  console.log(
    "Koneksi Supabase dan tabel utama siap. Tidak ada data yang diubah.",
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : "Pemeriksaan gagal.");
  process.exitCode = 1;
}
