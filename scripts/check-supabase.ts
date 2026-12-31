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
  const businessId = checks[0].data?.[0]?.id;
  if (businessId) {
    const owner = await db
      .from("memberships")
      .select("user_id")
      .eq("business_id", businessId)
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();
    if (owner.error) throw new Error("Akses pemilik belum dapat diperiksa.");
    if (owner.data) {
      const result = await db.rpc("read_business", {
        p_business_id: businessId,
        p_actor_id: owner.data.user_id,
      });
      if (result.error) throw new Error("RPC pembacaan usaha belum siap.");
      if (result.data?.deliveryEditing !== true)
        throw new Error(
          "Koneksi siap, tetapi fitur ubah pengiriman memerlukan migrasi 9: 202612310009_delivery_corrections.sql.",
        );
      if (result.data?.actualBelanjaPayments !== true)
        throw new Error(
          "Koneksi siap, tetapi BELANJA di atas anggaran memerlukan migrasi 10: 202612310010_actual_belanja.sql.",
        );
    }
  }
  console.log(
    "Koneksi Supabase dan tabel utama siap. Tidak ada data yang diubah.",
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : "Pemeriksaan gagal.");
  process.exitCode = 1;
}
