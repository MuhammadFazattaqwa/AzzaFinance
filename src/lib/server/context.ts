import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Actor, State } from "../domain/types";
import { today } from "../formatting";
import { cashCategory } from "../domain/cash-category";
import { stampRuleCommand } from "@/features/recurring/rule-input";
import { execute, assert } from "../domain/engine";
import { configured, supabaseAuth, adminClient } from "../supabase/server";
export async function getActor(): Promise<Actor | null> {
  if (!configured()) return null;
  const auth = await supabaseAuth();
  const {
    data: { user },
    error,
  } = await auth.auth.getUser();
  if (error || !user) return null;
  const { data: member, error: membershipError } = await adminClient()
    .from("memberships")
    .select("business_id,role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (membershipError)
    throw new Error(
      "Gagal memverifikasi akses usaha. Periksa migrasi Supabase.",
    );
  if (!member) return null;
  return { id: user.id, businessId: member.business_id, role: member.role };
}
export async function requireActor() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  return actor;
}
export async function readState(actor: Actor): Promise<State> {
  const { data, error } = await adminClient().rpc("read_business", {
    p_business_id: actor.businessId,
    p_actor_id: actor.id,
  });
  if (error)
    throw new Error(
      "Gagal membaca database usaha. Periksa konfigurasi dan migrasi.",
    );
  return data as State;
}
export async function postCommand(actor: Actor, input: unknown) {
  const command = input as { type?: string; kind?: string };
  assert(
    !["plan", "cancelPlan"].includes(command?.type ?? "") &&
      !(command?.type === "draft" && command?.kind === "plan"),
    "Fitur rencana dana sudah dihapus.",
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    const state = await readState(actor),
      result = execute(
        state,
        stampRuleCommand(input, state.operations, today()),
        actor,
      );
    if (result.duplicate) return result;
    const { error } = await adminClient().rpc("commit_business", {
      p_business_id: actor.businessId,
      p_actor_id: actor.id,
      p_revision: state.revision,
      p_state: result.state,
    });
    if (!error) return result;
    if (error.message.includes("revision_conflict")) continue;
    throw new Error(
      "Posting database ditolak. Tidak ada perubahan yang disimpan.",
    );
  }
  throw new Error(
    "Data berubah oleh pengguna lain. Tinjau ulang dan coba lagi.",
  );
}
export async function sameOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("host");
  assert(
    origin && new URL(origin).host === host,
    "Permintaan dari sumber lain ditolak.",
  );
}
export function publicState(s: State, actor: Actor): State {
  if (actor.role === "owner")
    return {
      ...s,
      drafts: s.drafts.filter(
        (d) => d.createdBy === actor.id && d.role === actor.role,
      ),
    };
  return {
    ...s,
    debts: [],
    debtPayments: [],
    runs: [],
    pockets: [],
    plans: [],
    audit: [],
    operations: [],
    recurringRules: s.recurringRules.filter(
      (r) => r.method === "outlet_offset",
    ),
    recurringCharges: s.recurringCharges.filter(
      (c) => c.method === "outlet_offset",
    ),
    recurringPayments: s.recurringPayments.map((p) =>
      p.method === "outlet_offset" ? p : { ...p, note: "" },
    ),
    attendance: [],
    drafts: s.drafts.filter(
      (d) => d.createdBy === actor.id && d.role === actor.role,
    ),
    rules: { ...s.rules, productionReserve: 0 },
    ledger: s.ledger.map((raw) => {
      const e = { ...raw, category: cashCategory(s, raw) };
      return ["debt_payment", "loan", "recurring_payment"].includes(e.category)
        ? { ...e, description: "Pergerakan dana pemilik (rincian dibatasi)" }
        : e;
    }),
  };
}
