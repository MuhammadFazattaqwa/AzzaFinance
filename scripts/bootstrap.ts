import { randomUUID } from "node:crypto";
import { serverDatabase, ownerId } from "./supabase-env";

try {
  const db = serverDatabase(),
    userId = ownerId(process.argv[2]);
  const {
    data: { user },
    error: userError,
  } = await db.auth.admin.getUserById(userId);
  if (userError || !user)
    throw new Error(
      "Akun pemilik belum ditemukan. Buat pengguna melalui Authentication > Users dan periksa UUID-nya.",
    );
  const { data: existing, error: memberError } = await db
    .from("memberships")
    .select("business_id,role")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (memberError)
    throw new Error(
      "Tabel keanggotaan belum siap. Jalankan migrasi terlebih dahulu.",
    );
  if (existing) {
    if (existing.role !== "owner")
      throw new Error(
        "Pengguna ini sudah terdaftar sebagai operator. Gunakan akun pemilik.",
      );
    console.log(
      `Usaha pemilik sudah tersedia: ${existing.business_id}. Tidak membuat duplikat.`,
    );
  } else {
    const businessId = randomUUID();
    const { error } = await db.rpc("bootstrap_business", {
      p_business_id: businessId,
      p_user_id: userId,
      p_name: "Azza Snack",
    });
    if (error)
      throw new Error("Setup usaha ditolak. Periksa migrasi dan key server.");
    console.log(
      `Usaha kosong dibuat: ${businessId}. Lanjutkan dengan npm run db:owner-setup.`,
    );
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Setup pemilik gagal.",
  );
  process.exitCode = 1;
}
