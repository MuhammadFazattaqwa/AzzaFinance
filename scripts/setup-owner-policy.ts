import { serverDatabase, ownerId } from "./supabase-env";
import { execute } from "../src/lib/domain/engine";
import type { State } from "../src/lib/domain/types";
import { today } from "../src/lib/formatting";

try {
  const db = serverDatabase(),
    userId = ownerId(process.argv[2]);
  const { data: member, error } = await db
    .from("memberships")
    .select("business_id,role")
    .eq("user_id", userId)
    .eq("role", "owner")
    .limit(1)
    .maybeSingle();
  if (error || !member)
    throw new Error(
      "Jalankan db:bootstrap untuk akun pemilik terlebih dahulu.",
    );
  const actor = {
    id: userId,
    businessId: member.business_id,
    role: "owner" as const,
  };
  for (const [type, key] of [
    ["recurringImport", "d9126586-1230-4c80-9801-2abf06170021"],
    ["recurringOwnerSchedule", "d9126586-1230-4c80-9801-2abf06170022"],
    ["recurringDebtSync", "d9126586-1230-4c80-9801-2abf06170023"],
  ]) {
    let complete = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const read = await db.rpc("read_business", {
        p_business_id: member.business_id,
        p_actor_id: userId,
      });
      if (read.error)
        throw new Error(
          "Skema belum siap. Jalankan migrasi sebelum setup tanggungan.",
        );
      const state = read.data as State;
      if (
        type === "recurringOwnerSchedule" &&
        state.operations.some((o) => o.type === type)
      ) {
        complete = true;
        break;
      }
      const existing = state.operations.find((o) => o.key === key);
      const result = execute(
        state,
        { type, key, date: existing?.date ?? today() },
        actor,
      );
      if (result.duplicate) {
        complete = true;
        break;
      }
      if (JSON.stringify(result.state.ledger) !== JSON.stringify(state.ledger))
        throw new Error("Setup tidak boleh mengubah transaksi kas.");
      const saved = await db.rpc("commit_business", {
        p_business_id: member.business_id,
        p_actor_id: userId,
        p_revision: state.revision,
        p_state: result.state,
      });
      if (!saved.error) {
        complete = true;
        break;
      }
      if (!saved.error.message.includes("revision_conflict"))
        throw new Error(
          "Database menolak setup. Periksa migrasi dan hak akses pemilik.",
        );
    }
    if (!complete)
      throw new Error(
        "Data berubah saat setup. Jalankan kembali perintah yang sama.",
      );
  }
  console.log(
    "17 tanggungan, jadwal terkonfirmasi, dan hubungan utang siap. Tidak ada pembayaran atau saldo awal yang diimpor.",
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : "Setup gagal.");
  process.exitCode = 1;
}
