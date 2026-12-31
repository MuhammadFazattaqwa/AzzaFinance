import { randomUUID } from "node:crypto";
import { serverDatabase, ownerId } from "./supabase-env";
import { execute } from "../src/lib/domain/engine";
import type { State, Actor } from "../src/lib/domain/types";
import { today } from "../src/lib/formatting";
import { lotStock } from "../src/lib/domain/product-stock";
import {
  legacyReturnRecovery,
  legacyReturnRecoveryInput,
  assertReturnRecoveryOnly,
} from "../src/features/settlements/legacy-returns";

try {
  const apply = process.argv.includes("--apply"),
    ids = process.argv
      .filter((a) => a.startsWith("--lot="))
      .map((a) => a.slice(6));
  if (
    !ids.length ||
    ids.some((id) => !/^\w{8}-\w{4}-\w{4}-\w{4}-\w{12}$/.test(id))
  )
    throw Error(
      "Pilih lot tertentu dengan --lot=UUID. Tanpa --apply hanya menampilkan pratinjau.",
    );
  const db = serverDatabase(),
    user = ownerId();
  const membership = await db
    .from("memberships")
    .select("business_id,role")
    .eq("user_id", user)
    .eq("role", "owner")
    .maybeSingle();
  if (membership.error || !membership.data)
    throw Error("Akses pemilik tidak tersedia.");
  const actor: Actor = {
    id: user,
    businessId: membership.data.business_id,
    role: "owner",
  };
  const read = async () => {
    const r = await db.rpc("read_business", {
      p_business_id: actor.businessId,
      p_actor_id: user,
    });
    if (r.error) throw Error("Pembacaan data gagal.");
    return r.data as State;
  };
  for (const id of new Set(ids)) {
    let finished = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      const state = await read(),
        detail = legacyReturnRecovery(state, id, today()),
        product = state.products.find(
          (p) => p.id === detail.lot?.productId,
        )?.name;
      if (!detail.eligible) {
        if (
          state.operations.some((o) => o.returnStockRecovery?.lotId === id) &&
          detail.reason ===
            "Tidak ada rincian retur lama yang perlu dipulihkan."
        ) {
          console.log(
            JSON.stringify({
              product,
              status: "Sudah dipulihkan",
              available: lotStock(detail.lot!, today()).available,
            }),
          );
          finished = true;
          break;
        }
        throw Error(`${product ?? id}: ${detail.reason}`);
      }
      const input = legacyReturnRecoveryInput(state, id, today())!;
      const result = execute(
        state,
        { type: "openingStock", ...input, date: today(), key: randomUUID() },
        actor,
      );
      assertReturnRecoveryOnly(state, result.state, id);
      console.log(
        JSON.stringify({
          mode: apply ? "apply" : "preview",
          product,
          physical: detail.lot!.ready,
          restoredReturnQty: detail.qty,
          availableBefore: lotStock(detail.lot!, today()).available,
          availableAfter: lotStock(
            result.state.lots.find((l) => l.id === id)!,
            today(),
          ).available,
        }),
      );
      if (!apply) {
        finished = true;
        break;
      }
      const posted = await db.rpc("commit_business", {
        p_business_id: actor.businessId,
        p_actor_id: user,
        p_revision: state.revision,
        p_state: result.state,
      });
      if (posted.error) {
        if (posted.error.message.includes("revision_conflict")) continue;
        throw Error(
          "Pemulihan ditolak database; muat ulang sebelum mencoba lagi.",
        );
      }
      const saved = await read();
      if (
        !saved.operations.some(
          (o) =>
            o.id === result.sourceId && o.returnStockRecovery?.lotId === id,
        )
      )
        throw Error("Hasil pemulihan belum dapat diverifikasi.");
      console.log(
        JSON.stringify({
          product,
          status: "Tersimpan dan diverifikasi",
          available: lotStock(
            saved.lots.find((l) => l.id === id)!,
            today(),
          ).available,
        }),
      );
      finished = true;
      break;
    }
    if (!finished)
      throw Error("Data terus berubah; tinjau ulang sebelum pemulihan.");
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : "Pemulihan gagal.");
  process.exitCode = 1;
}
