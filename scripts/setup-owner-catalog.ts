import { serverDatabase, ownerId } from "./supabase-env";
import { execute } from "../src/lib/domain/engine";
import type { State } from "../src/lib/domain/types";
import { today } from "../src/lib/formatting";
import {
  ownerCatalogTargets,
  catalogCommand,
  assertCatalogOnly,
} from "../src/features/production/owner-catalog";

try {
  const db = serverDatabase(),
    userId = ownerId();
  const { data: members, error } = await db
    .from("memberships")
    .select("business_id,role")
    .eq("user_id", userId)
    .eq("role", "owner");
  if (error || members?.length !== 1)
    throw new Error("Akun pemilik harus terhubung ke tepat satu usaha.");
  const actor = {
    id: userId,
    businessId: members[0].business_id,
    role: "owner" as const,
  };
  const read = async () => {
    const { data, error } = await db.rpc("read_business", {
      p_business_id: actor.businessId,
      p_actor_id: userId,
    });
    if (error)
      throw new Error(
        "Data usaha tidak dapat dibaca. Periksa koneksi dan migrasi.",
      );
    return data as State;
  };
  const targets = ownerCatalogTargets(),
    before = await read();
  let preview = before;
  const changes = [];
  for (const target of targets) {
    const command = catalogCommand(preview, target, today());
    if (!command) continue;
    const result = execute(preview, command, actor);
    assertCatalogOnly(preview, result.state);
    preview = result.state;
    changes.push({ kind: target.kind, name: target.name, price: target.price });
  }
  if (process.argv.includes("--dry-run")) {
    console.log(
      JSON.stringify({ mode: "preview", changes, cashTransactions: 0 }),
    );
  } else {
    let saved = 0,
      skipped = 0;
    for (const target of targets) {
      let complete = false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const state = await read(),
          command = catalogCommand(state, target, today());
        if (!command) {
          skipped++;
          complete = true;
          break;
        }
        const result = execute(state, command, actor);
        assertCatalogOnly(state, result.state);
        const posted = await db.rpc("commit_business", {
          p_business_id: actor.businessId,
          p_actor_id: userId,
          p_revision: state.revision,
          p_state: result.state,
        });
        if (!posted.error) {
          saved++;
          complete = true;
          console.log(`Tersimpan: ${target.name}`);
          break;
        }
        if (!posted.error.message.includes("revision_conflict"))
          throw new Error(
            `Database menolak penyimpanan ${target.name} (${posted.error.code || "jaringan"}): ${posted.error.message.replace(/https?:\/\/\S+/g, "[alamat disembunyikan]")}. Jalankan ulang untuk melanjutkan tanpa duplikasi.`,
          );
      }
      if (!complete)
        throw new Error(
          `Data berubah saat menyimpan ${target.name}. Jalankan ulang perintah yang sama.`,
        );
    }
    const after = await read();
    // Concurrent legitimate activity is allowed; every individual import commit
    // above has already been checked against its own latest database snapshot.
    if (after.revision === before.revision + saved)
      assertCatalogOnly(before, after);
    console.log(
      JSON.stringify({
        status: "selesai",
        saved,
        skipped,
        products: after.products.length,
        materials: after.materials.length,
        outlets: after.outlets.length,
        productionTemplates: after.drafts.filter(
          (d) => d.kind === "productionEstimate" && d.status === "draft",
        ).length,
        cashTransactions: 0,
        stockPosted: 0,
      }),
    );
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Impor katalog gagal.",
  );
  process.exitCode = 1;
}
