import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { emptyState, type Actor, type State } from "@/lib/domain/types";
import { execute } from "@/lib/domain/engine";
import { businessDayReport } from "@/features/reporting/business-day-report";
import { today, addDays } from "@/lib/formatting";
import {
  ownerCatalogTargets,
  catalogCommand,
  assertCatalogOnly,
} from "@/features/production/owner-catalog";
import {
  openingCorrectionInput,
  openingRecoveryInput,
} from "@/features/materials/opening-correction";
import { productionStockCorrectionInput } from "@/features/production/stock-correction";
import { dailyMaterialPurchases } from "@/features/materials/daily-purchases";
import { receiptDeductionCorrectionInput } from "@/features/settlements/outlet-deduction";
import { receiptNet, receiptFree, receiptDeducted } from "@/lib/domain/finance";
import { orderProgress, orderPaymentSummary } from "@/features/orders/service";
import { recurringAgenda } from "@/features/recurring/schedule";
import { productStock } from "@/lib/domain/product-stock";
import { deliveryEditInput } from "@/features/distribution/correction";
import {
  legacyReturnRecoveryInput,
  assertReturnRecoveryOnly,
} from "@/features/settlements/legacy-returns";
let db: PGlite;
const owner = randomUUID(),
  other = randomUUID(),
  operator = randomUUID(),
  business = randomUUID(),
  second = randomUUID();
const actor: Actor = { id: owner, businessId: business, role: "owner" };
let state: State = emptyState(business);
const date = addDays(today(), -1);
async function commit(
  next: State,
  previousRevision = state.revision,
  actorId = owner,
) {
  await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
    business,
    actorId,
    previousRevision,
    JSON.stringify(next),
  ]);
}
async function post(command: Record<string, unknown>) {
  const r = execute(state, { date, key: randomUUID(), ...command }, actor);
  await commit(r.state);
  state = r.state;
  return r.sourceId;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$; grant usage on schema auth to authenticated,service_role;grant execute on function auth.uid() to authenticated,service_role;",
  );
  await db.exec(
    readFileSync("supabase/migrations/202612290001_foundation.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612290003_bootstrap.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612290004_recurring.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612290005_recurring_schedules.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612300006_linked_debt_payments.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612300007_retire_fund_plans.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612300008_orders_holidays.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202612310009_delivery_corrections.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612310010_actual_belanja.sql", "utf8"),
  );
  await db.query("insert into auth.users(id) values($1),($2),($3)", [
    owner,
    other,
    operator,
  ]);
  await db.query("select public.bootstrap_business($1,$2,$3)", [
    business,
    owner,
    "Azza uji",
  ]);
  await db.query("select public.bootstrap_business($1,$2,$3)", [
    second,
    other,
    "Usaha lain",
  ]);
  await db.query("insert into public.memberships values($1,$2,'operator')", [
    business,
    operator,
  ]);
});
afterAll(async () => {
  await db?.close();
});
describe("PostgreSQL migrations, atomic RPC and RLS", () => {
  it("persists cash category corrections atomically without updating immutable ledger records", async () => {
    const b = randomUUID(),
      u = randomUUID(),
      op = randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [u, op]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Koreksi kategori uji",
    ]);
    await db.query("insert into public.memberships values($1,$2,'operator')", [
      b,
      op,
    ]);
    let current = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const save = async (c: Record<string, unknown>) => {
      const r = execute(current, { date, key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        current.revision,
        JSON.stringify(r.state),
      ]);
      current = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) as state",
          [b, u],
        )
      ).rows[0].state;
      expect(current).toEqual(r.state);
      return r.sourceId;
    };
    const account = await save({
      type: "account",
      name: "DANA SETORAN",
      kind: "cash",
      protected: false,
      opening: 100000,
    });
    const source = await save({
      type: "cash",
      accountId: account,
      category: "withdrawal",
      amount: 10000,
      description: "Bayar Tahlilan",
    });
    const ledger = structuredClone(current.ledger);
    const command = {
      type: "reverseCash",
      date: today(),
      key: randomUUID(),
      sourceId: source,
      reclassifyTo: "expense",
      expectedCategory: "withdrawal",
      reason: "Koreksi kategori sesuai pemilik",
    };
    const forged = execute(current, command, a).state;
    forged.operations.at(-1)!.actorId = op;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        op,
        current.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("owner_required");
    await save(command);
    expect(current.ledger).toEqual(ledger);
    expect(
      businessDayReport(current, { from: date, to: date }).days[0]
        .operatingCost,
    ).toBe(10000);
    expect(current.operations.at(-1)?.cashCategoryChange?.toCategory).toBe(
      "expense",
    );
  });
  it("persists account edits and reversible removal without changing cash history or allowing operator access", async () => {
    const b = randomUUID(),
      u = randomUUID(),
      op = randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [u, op]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Pengelolaan tabungan uji",
    ]);
    await db.query("insert into public.memberships values($1,$2,'operator')", [
      b,
      op,
    ]);
    let current = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const save = async (c: Record<string, unknown>) => {
      const r = execute(current, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        current.revision,
        JSON.stringify(r.state),
      ]);
      const persisted = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) as state",
          [b, u],
        )
      ).rows[0].state;
      expect(persisted).toEqual(r.state);
      current = persisted;
      return r.sourceId;
    };
    const cash = await save({
      type: "account",
      name: "DANA SETORAN",
      kind: "cash",
      opening: 50000,
      protected: false,
    });
    const savings = await save({
      type: "account",
      name: "Tabungan",
      kind: "bank",
      opening: 0,
      protected: false,
    });
    await save({
      type: "transfer",
      fromId: cash,
      toId: savings,
      amount: 10000,
    });
    const ledgerBefore = structuredClone(current.ledger);
    await save({
      type: "account",
      id: savings,
      name: "Tabungan keluarga",
      kind: "savings",
      opening: 0,
      protected: false,
    });
    expect(current.ledger).toEqual(ledgerBefore);
    expect(current.operations.at(-1)?.accountChange).toMatchObject({
      before: { kind: "bank" },
      after: { kind: "savings" },
    });
    const pId = await save({
      type: "pocket",
      name: "Beli alat",
      accountId: savings,
      amount: 5000,
      target: 20000,
      protected: true,
    });
    await save({
      type: "pocket",
      ...current.pockets.find((p) => p.id === pId)!,
      archived: true,
      amount: 0,
      expectedAmount: 5000,
      reason: "Lepas alokasi pos",
    });
    expect(current.pockets.find((p) => p.id === pId)).toMatchObject({
      archived: true,
      amount: 0,
    });
    expect(current.ledger).toEqual(ledgerBefore);
    await save({
      type: "transfer",
      fromId: savings,
      toId: cash,
      amount: 10000,
    });
    const ledgerFinal = structuredClone(current.ledger);
    await save({
      type: "accountPolicy",
      accountId: savings,
      archived: true,
      protected: false,
      reason: "Hapus akun kosong",
    });
    expect(current.accounts.find((a) => a.id === savings)?.archived).toBe(true);
    expect(current.ledger).toEqual(ledgerFinal);
    const forged = execute(
      current,
      {
        type: "accountPolicy",
        date: today(),
        key: randomUUID(),
        accountId: savings,
        archived: false,
        protected: false,
        reason: "Pulihkan akun",
      },
      a,
    ).state;
    forged.operations.at(-1)!.actorId = op;
    forged.audit.at(-1)!.actorId = op;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        op,
        current.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("owner_required");
    await save({
      type: "accountPolicy",
      accountId: savings,
      archived: false,
      protected: false,
      reason: "Pulihkan akun",
    });
    expect(current.ledger).toEqual(ledgerFinal);
    expect(current.accounts.find((a) => a.id === savings)?.archived).toBe(
      false,
    );
  });
  it("records actual BELANJA above budget while preserving the fixed-payment and cash-integrity guards", async () => {
    const b = randomUUID(),
      u = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Belanja aktual uji",
    ]);
    let s = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const commitState = async (next: State) =>
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(next),
      ]);
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await commitState(r.state);
      s = r.state;
      return r.sourceId;
    };
    const account = await save({
      type: "account",
      name: "DANA SETORAN",
      kind: "cash",
      protected: false,
      opening: 1000000,
    });
    await save({ type: "recurringImport" });
    const rule = s.recurringRules.find(
        (r) => r.code === "owner-20261229-belanja",
      )!,
      arisan = s.recurringRules.find(
        (r) => r.code === "owner-20261229-arisan",
      )!;
    const command = {
      type: "recurringPay",
      key: randomUUID(),
      date: today(),
      chargeDate: today(),
      ruleId: rule.id,
      accountId: account,
      amount: 66000,
    };
    const r = execute(s, command, a),
      mismatch = structuredClone(r.state);
    mismatch.ledger.at(-1)!.amount = -50000;
    await expect(commitState(mismatch)).rejects.toThrow(
      "recurring_cash_mismatch",
    );
    const fixed = execute(
      s,
      { ...command, key: randomUUID(), amount: 150000 },
      a,
    ).state;
    fixed.recurringCharges[0].ruleId = arisan.id;
    fixed.recurringCharges[0].name = arisan.name;
    fixed.recurringCharges[0].amount = arisan.amount;
    fixed.recurringPayments[0].ruleId = arisan.id;
    await expect(commitState(fixed)).rejects.toThrow("recurring_overpayment");
    await commitState(r.state);
    s = r.state;
    const paid = structuredClone(s.recurringPayments[0]);
    await save({ ...command, key: randomUUID(), amount: 10000 });
    const read = await db.query<{ state: State }>(
        "select public.read_business($1,$2) as state",
        [b, u],
      ),
      state = read.rows[0].state;
    expect(state.actualBelanjaPayments).toBe(true);
    expect(state.recurringCharges[0].amount).toBe(50000);
    expect(state.recurringPayments[0]).toEqual(paid);
    expect(state.recurringPayments.reduce((n, p) => n + p.amount, 0)).toBe(
      76000,
    );
    expect(state.ledger.reduce((n, e) => n + e.amount, 0)).toBe(924000);
    expect(
      recurringAgenda(state, today(), today()).find(
        (row) => row.rule.id === rule.id,
      ),
    ).toMatchObject({ paid: 76000, amount: 50000, remaining: 0 });
    expect(execute(state, command, a).duplicate).toBe(true);
  });
  it("recovers legacy return metadata with unchanged physical stock and immutable financial records", async () => {
    const b = randomUUID(),
      u = randomUUID(),
      op = randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [u, op]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Pemulihan retur uji",
    ]);
    await db.query("insert into public.memberships values($1,$2,'operator')", [
      b,
      op,
    ]);
    let s = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date, key: randomUUID(), ...c }, a);
      if (c.type === "reconcile") delete r.state.lots[0].returnedStock;
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = r.state;
      return r.sourceId;
    };
    const p = await save({
        type: "product",
        name: "Tahu Bakso",
        unit: "Biji",
        price: 2200,
      }),
      o = await save({ type: "outlet", name: "Lapak uji", prices: {} }),
      lot = await save({
        type: "openingStock",
        productId: p,
        qty: 20,
        value: 20000,
        estimated: false,
        expiresOn: date,
        reason: "Stok uji",
      }),
      delivery = await save({
        type: "delivery",
        outletId: o,
        lines: [{ lotId: lot, qty: 20, price: 2200 }],
      });
    await save({
      type: "reconcile",
      deliveryId: delivery,
      salesDate: date,
      receiptDate: date,
      receipt: 0,
      lines: [
        {
          lineId: s.deliveries[0].lines[0].id,
          sold: 16,
          returned: 4,
          damaged: 0,
          remaining: 0,
          saleable: true,
        },
      ],
    });
    const before = structuredClone(s),
      command = {
        type: "openingStock",
        ...legacyReturnRecoveryInput(s, lot, today())!,
        date: today(),
        key: randomUUID(),
      },
      result = execute(s, command, a);
    assertReturnRecoveryOnly(before, result.state, lot);
    const unauthorized = structuredClone(result.state);
    unauthorized.operations.at(-1)!.actorId = op;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        op,
        s.revision,
        JSON.stringify(unauthorized),
      ]),
    ).rejects.toThrow("owner_required");
    await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
      b,
      u,
      s.revision,
      JSON.stringify(result.state),
    ]);
    const read = await db.query<{ state: State }>(
        "select public.read_business($1,$2) as state",
        [b, u],
      ),
      saved = read.rows[0].state;
    expect(productStock(saved, p, today()).available).toBe(4);
    expect(saved.lots[0]).toMatchObject({
      qty: 20,
      ready: 4,
      totalCost: 20000,
      disposed: 16,
    });
    expect(saved.reconciliations).toEqual(before.reconciliations);
    expect(saved.sales).toEqual(before.sales);
    expect(saved.movements).toEqual(before.movements);
    expect(saved.ledger).toEqual(before.ledger);
    expect(saved.operations.at(-1)?.returnStockRecovery).toMatchObject({
      lotId: lot,
      returns: [{ qty: 4, date: today() }],
    });
    expect(execute(saved, command, a).duplicate).toBe(true);
    const normalized = await db.query<{ qty: number; ready: number }>(
      "select qty::integer,ready::integer from public.production_outputs where business_id=$1 and id=$2",
      [b, lot],
    );
    expect(normalized.rows).toEqual([{ qty: 20, ready: 4 }]);
  });
  it("atomically replaces unused delivery lines and retains audited stock movements for subsequent reconciliation", async () => {
    const b = randomUUID(),
      u = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Koreksi pengiriman uji",
    ]);
    let s = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = r.state;
      return r.sourceId;
    };
    const p = await save({
        type: "product",
        name: "Tahu Bakso",
        unit: "Biji",
        price: 2200,
      }),
      o = await save({ type: "outlet", name: "PAK FAIZIN", prices: {} });
    const lot = await save({
      type: "openingStock",
      productId: p,
      qty: 20,
      value: 20000,
      estimated: false,
      expiresOn: today(),
      reason: "Stok uji",
    });
    const delivery = await save({
        type: "delivery",
        outletId: o,
        lines: [{ lotId: lot, qty: 15, price: 2200 }],
      }),
      old = structuredClone(s.deliveries[0]);
    const correction = await save({
      type: "deliveryCorrection",
      ...deliveryEditInput(s, delivery)!,
      lines: [{ lotId: lot, qty: 8, price: 2100 }],
    });
    const read = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [b, u],
    );
    expect(read.rows[0].state.deliveryEditing).toBe(true);
    expect(read.rows[0].state.deliveries).toEqual(s.deliveries);
    const rows = await db.query<{ id: string; qty: number; price: number }>(
      "select id,qty::integer,price::integer from public.distribution_lines where business_id=$1 and distribution_id=$2",
      [b, delivery],
    );
    expect(rows.rows).toEqual([
      { id: s.deliveries[0].lines[0].id, qty: 8, price: 2100 },
    ]);
    expect(rows.rows[0].id).not.toBe(old.lines[0].id);
    expect(
      read.rows[0].state.operations.find((op) => op.id === correction)
        ?.deliveryCorrection,
    ).toEqual({ deliveryId: delivery, before: old, after: s.deliveries[0] });
    expect(read.rows[0].state.lots[0].ready).toBe(12);
    expect(read.rows[0].state.ledger).toEqual([]);
    await save({
      type: "reconcile",
      deliveryId: delivery,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: s.deliveries[0].lines[0].id,
          sold: 8,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
    });
    const normalized = await db.query<{ sold: number }>(
      "select sold::integer from public.distribution_lines where business_id=$1 and distribution_id=$2",
      [b, delivery],
    );
    expect(normalized.rows[0].sold).toBe(8);
    expect(s.sales[0]).toMatchObject({ qty: 8, amount: 16800 });
    // Even a forged state cannot replace already reconciled rows through the RPC.
    const forged = structuredClone(s),
      op = forged.operations.find((op) => op.id === correction)!;
    forged.operations.push({
      ...op,
      id: randomUUID(),
      key: randomUUID(),
      deliveryCorrection: {
        deliveryId: delivery,
        before: structuredClone(s.deliveries[0]),
        after: structuredClone(s.deliveries[0]),
      },
    });
    forged.revision++;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("reconciled_delivery_cannot_edit");
    const revision = await db.query<{ revision: number }>(
      "select revision::integer from public.businesses where id=$1",
      [b],
    );
    expect(revision.rows[0].revision).toBe(s.revision);
  });
  it("rejects stale delivery snapshots at the database boundary and rolls back all changes", async () => {
    const b = randomUUID(),
      u = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Koreksi atomik uji",
    ]);
    let s = emptyState(b);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = r.state;
      return r.sourceId;
    };
    const p = await save({
        type: "product",
        name: "Tahu",
        unit: "Biji",
        price: 2200,
      }),
      o = await save({ type: "outlet", name: "Lapak uji", prices: {} }),
      lot = await save({
        type: "openingStock",
        productId: p,
        qty: 10,
        value: 10000,
        estimated: false,
        expiresOn: today(),
        reason: "Stok uji",
      });
    const delivery = await save({
      type: "delivery",
      outletId: o,
      lines: [{ lotId: lot, qty: 10, price: 2200 }],
    });
    const next = execute(
      s,
      {
        type: "deliveryCorrection",
        key: randomUUID(),
        ...deliveryEditInput(s, delivery)!,
        date: today(),
        lines: [{ lotId: lot, qty: 7, price: 2200 }],
      },
      a,
    ).state;
    next.operations.at(-1)!.deliveryCorrection!.before.note = "snapshot salah";
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(next),
      ]),
    ).rejects.toThrow("delivery_changed");
    const read = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [b, u],
    );
    expect(read.rows[0].state.deliveries).toEqual(s.deliveries);
    expect(read.rows[0].state.lots[0].ready).toBe(0);
    expect(read.rows[0].state.revision).toBe(s.revision);
    next.operations.at(-1)!.deliveryCorrection!.before = structuredClone(
      s.deliveries[0],
    );
    const restricted = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [restricted]);
    await db.query("insert into public.memberships values($1,$2,'operator')", [
      b,
      restricted,
    ]);
    next.operations.at(-1)!.actorId = restricted;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        restricted,
        s.revision,
        JSON.stringify(next),
      ]),
    ).rejects.toThrow("owner_required");
  });
  it("persists automatic next-day returns and a 300-unit target as only 296 new units without losing historical cost", async () => {
    const b = randomUUID(),
      u = randomUUID(),
      yesterday = addDays(today(), -1);
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Retur dan target uji",
    ]);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    let s = emptyState(b);
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) state",
          [b, u],
        )
      ).rows[0].state;
      return r.sourceId;
    };
    const productId = await save({
        type: "product",
        date: yesterday,
        name: "Tahu Bakso",
        unit: "Biji",
        price: 2200,
      }),
      outletId = await save({
        type: "outlet",
        date: yesterday,
        name: "Lapak retur",
        prices: {},
      }),
      lotId = await save({
        type: "openingStock",
        date: yesterday,
        productId,
        qty: 300,
        value: 877500,
        estimated: false,
        expiresOn: yesterday,
        reason: "Stok uji",
      });
    const deliveryId = await save({
      type: "delivery",
      date: yesterday,
      outletId,
      lines: [{ lotId, qty: 300, price: 2200 }],
    });
    await save({
      type: "reconcile",
      deliveryId,
      returnPolicy: "next_day",
      salesDate: yesterday,
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: s.deliveries[0].lines[0].id,
          sold: 296,
          returned: 4,
          damaged: 0,
          remaining: 0,
        },
      ],
    });
    expect(productStock(s, productId, today()).available).toBe(4);
    expect(s.reconciliations[0]).toMatchObject({
      returnPolicy: "next_day",
      lines: [{ saleable: true, returnedExpiresOn: today() }],
    });
    expect(s.lots[0]).toMatchObject({
      expiresOn: yesterday,
      ready: 4,
      totalCost: 877500,
    });
    const batchId = await save({
      type: "production",
      targetStock: true,
      quantityOnly: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs: [{ productId, qty: 300, expectedReady: 4, expiresOn: today() }],
    });
    expect(productStock(s, productId, today()).available).toBe(300);
    expect(s.lots.at(-1)).toMatchObject({
      batchId,
      qty: 296,
      ready: 296,
      uncosted: true,
    });
    expect(s.batches.at(-1)?.targets?.[0]).toMatchObject({
      targetQty: 300,
      returnedQty: 4,
      producedQty: 296,
    });
    expect(s.ledger).toHaveLength(0);
    await save({
      type: "directSale",
      customer: "Pembeli retur",
      amountReceived: 0,
      productLines: [{ productId, qty: 300, price: 2200 }],
    });
    expect(s.lots[0].returnedStock?.[0]).toMatchObject({
      qty: 0,
      receivedQty: 4,
      expiresOn: today(),
    });
    expect(
      s.sales
        .filter((sale) => sale.lotId === lotId)
        .reduce((n, sale) => n + sale.cost, 0),
    ).toBe(877500);
    const normalized = await db.query<{ qty: string; ready: string }>(
      "select qty,ready from public.production_outputs where business_id=$1 and id=$2",
      [b, s.lots.at(-1)!.id],
    );
    expect(Number(normalized.rows[0].qty)).toBe(296);
    expect(Number(normalized.rows[0].ready)).toBe(0);
  });
  it("posts firm outlet orders as full sales and blocks incomplete handovers at the database boundary", async () => {
    const b = randomUUID(),
      u = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Pesanan pasti uji",
    ]);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    let s = emptyState(b);
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) state",
          [b, u],
        )
      ).rows[0].state;
      return r.sourceId;
    };
    const accountId = await save({
        type: "account",
        name: "Kas",
        kind: "cash",
        opening: 0,
        protected: false,
      }),
      productId = await save({
        type: "product",
        name: "Tahu",
        unit: "Biji",
        price: 2500,
      }),
      outletId = await save({
        type: "outlet",
        name: "Lapak pesanan pasti",
        prices: {},
      }),
      lotId = await save({
        type: "openingStock",
        productId,
        qty: 20,
        value: 0,
        estimated: true,
        expiresOn: addDays(today(), 5),
        reason: "Stok uji",
      });
    const orderId = await save({
      type: "order",
      kind: "outlet",
      outletId,
      customer: "",
      dueDate: today(),
      lines: [{ productId, qty: 10, price: 2500 }],
    });
    const command = {
      type: "directSale",
      orderId,
      outletId,
      accountId,
      amountReceived: 10000,
      lines: [{ lotId, qty: 10, price: 2500 }],
    };
    const invalid = execute(
      s,
      { ...command, date: today(), key: randomUUID() },
      a,
    ).state;
    invalid.sales[0].qty = 9;
    invalid.sales[0].amount = 22500;
    invalid.lots[0].ready = 11;
    invalid.lots[0].disposed = 9;
    for (const m of invalid.movements.filter(
      (m) => m.source === invalid.operations.at(-1)!.id,
    ))
      m.qty = "9";
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(invalid),
      ]),
    ).rejects.toThrow("firm_order_incomplete");
    await save(command);
    expect(s.orders[0].fulfillment).toBe("sale");
    expect(orderProgress(s, s.orders[0])).toMatchObject({
      remaining: 0,
      status: "Selesai",
    });
    expect(s.deliveries).toHaveLength(0);
    expect(s.lots[0].ready).toBe(10);
    expect(s.sales[0]).toMatchObject({
      outletId,
      orderId,
      qty: 10,
      amount: 25000,
    });
    expect(s.receipts[0].amount).toBe(10000);
    const beforePayment = structuredClone(s);
    await save({
      type: "receipt",
      orderId,
      outletId,
      accountId,
      amount: 15000,
      note: "Pelunasan pesanan",
    });
    expect(orderPaymentSummary(s, s.orders[0])).toMatchObject({
      status: "Lunas",
      total: 25000,
      cash: 25000,
      outstanding: 0,
    });
    expect(s.receipts.at(-1)?.orderId).toBe(orderId);
    expect(s.lots).toEqual(beforePayment.lots);
    expect(s.sales).toEqual(beforePayment.sales);
    expect(s.movements).toEqual(beforePayment.movements);
    expect(s.ledger.reduce((n, e) => n + e.amount, 0)).toBe(25000);
  });
  it("preserves legacy partial outlet orders alongside firm direct orders and rejects historical edits", async () => {
    const b = randomUUID(),
      u = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [u]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Pesanan uji",
    ]);
    const a: Actor = { id: u, businessId: b, role: "owner" };
    let s = emptyState(b);
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      if (c.type === "order" && c.kind === "outlet")
        delete r.state.orders.find((o) => o.id === r.sourceId)!.fulfillment;
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) state",
          [b, u],
        )
      ).rows[0].state;
      return r.sourceId;
    };
    const accountId = await save({
      type: "account",
      name: "Kas",
      kind: "cash",
      protected: false,
      opening: 0,
    });
    const productId = await save({
      type: "product",
      name: "Tahu pesanan",
      unit: "Biji",
      price: 2500,
    });
    const outletId = await save({
      type: "outlet",
      name: "Lapak pesanan",
      prices: {},
    });
    const lotId = await save({
      type: "openingStock",
      productId,
      qty: 20,
      value: 0,
      estimated: true,
      expiresOn: addDays(today(), 7),
      reason: "Stok uji",
    });
    const orderId = await save({
      type: "order",
      kind: "outlet",
      outletId,
      customer: "",
      dueDate: addDays(today(), 1),
      lines: [{ productId, qty: 10, price: 2500 }],
    });
    expect(s.sales).toHaveLength(0);
    expect(s.receipts).toHaveLength(0);
    expect(s.lots[0].ready).toBe(20);
    await save({
      type: "delivery",
      orderId,
      outletId,
      lines: [{ lotId, qty: 4, price: 2500 }],
    });
    expect(orderProgress(s, s.orders[0]).remaining).toBe(6);
    await save({
      type: "delivery",
      orderId,
      outletId,
      lines: [{ lotId, qty: 6, price: 2500 }],
    });
    expect(orderProgress(s, s.orders[0]).status).toBe("Selesai");
    expect(s.sales).toHaveLength(0);
    const forged = execute(
      s,
      {
        type: "product",
        id: productId,
        date: today(),
        key: randomUUID(),
        name: "Nama baru",
        unit: "Biji",
        price: 2500,
      },
      a,
    ).state;
    forged.orders[0].lines[0].qty = 11;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("fulfilled_order_immutable");
    const directId = await save({
      type: "order",
      kind: "direct",
      outletId: "",
      customer: "Bu Sari",
      dueDate: today(),
      lines: [{ productId, qty: 5, price: 3000 }],
    });
    await save({
      type: "directSale",
      orderId: directId,
      customer: "Bu Sari",
      accountId,
      amountReceived: 15000,
      lines: [{ lotId, qty: 5, price: 3000 }],
    });
    expect(orderProgress(s, s.orders[1]).status).toBe("Selesai");
    expect(s.sales[0]).toMatchObject({ orderId: directId, amount: 15000 });
    expect(
      (
        await db.query(
          "select * from public.customer_order_lines where business_id=$1",
          [b],
        )
      ).rows,
    ).toHaveLength(2);
    expect(
      (
        await db.query(
          "select order_id from public.distributions where business_id=$1",
          [b],
        )
      ).rows,
    ).toHaveLength(2);
  });
  it("persists selected holiday exceptions, enforces owner permissions and refuses to waive a paid obligation", async () => {
    const b = randomUUID(),
      u = randomUUID(),
      op = randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [u, op]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      b,
      u,
      "Libur uji",
    ]);
    await db.query(
      "insert into public.memberships(business_id,user_id,role) values($1,$2,'operator')",
      [b, op],
    );
    const a: Actor = { id: u, businessId: b, role: "owner" };
    let s = emptyState(b);
    const save = async (c: Record<string, unknown>) => {
      const r = execute(s, { date: today(), key: randomUUID(), ...c }, a);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(r.state),
      ]);
      s = (
        await db.query<{ state: State }>(
          "select public.read_business($1,$2) state",
          [b, u],
        )
      ).rows[0].state;
      return r.sourceId;
    };
    await save({ type: "recurringImport" });
    const emy = s.recurringRules.find((r) => r.code.endsWith("-emy"))!,
      arisan = s.recurringRules.find((r) => r.code.endsWith("-arisan"))!;
    const accountId = await save({
      type: "account",
      name: "Kas",
      kind: "cash",
      opening: 200000,
      protected: false,
    });
    await save({
      type: "recurringPay",
      ruleId: arisan.id,
      chargeDate: today(),
      amount: 110000,
      accountId,
    });
    const c = {
      type: "holiday",
      date: today(),
      key: randomUUID(),
      from: today(),
      to: addDays(today(), 1),
      reason: "Tahun baru",
      skippedRuleIds: [emy.id],
    };
    const forged = execute(s, c, a).state;
    forged.operations.at(-1)!.actorId = op;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        op,
        s.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("owner_required");
    const invalid = execute(s, c, a).state;
    invalid.holidays[0].skippedRuleIds.push(arisan.id);
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        b,
        u,
        s.revision,
        JSON.stringify(invalid),
      ]),
    ).rejects.toThrow("paid_obligation_cannot_be_skipped");
    const oldLedger = structuredClone(s.ledger),
      id = await save(c);
    expect(s.ledger).toEqual(oldLedger);
    expect(
      recurringAgenda(s, today(), today()).find((row) => row.rule.id === emy.id)
        ?.amount,
    ).toBe(0);
    expect(
      (
        await db.query(
          "select * from public.holiday_skips where business_id=$1",
          [b],
        )
      ).rows,
    ).toHaveLength(1);
    await save({
      type: "holidayCancel",
      holidayId: id,
      reason: "Usaha jadi buka",
    });
    expect(s.holidays[0].status).toBe("cancelled");
  });
  it("persists opening corrections atomically with immutable originals and owner enforcement", async () => {
    const correctionBusiness = randomUUID(),
      correctionOwner = randomUUID(),
      correctionOperator = randomUUID();
    await db.query("insert into auth.users(id) values($1),($2)", [
      correctionOwner,
      correctionOperator,
    ]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      correctionBusiness,
      correctionOwner,
      "Koreksi uji",
    ]);
    await db.query("insert into public.memberships values($1,$2,'operator')", [
      correctionBusiness,
      correctionOperator,
    ]);
    const correctionActor: Actor = {
      id: correctionOwner,
      businessId: correctionBusiness,
      role: "owner",
    };
    let current = emptyState(correctionBusiness);
    const save = async (command: Record<string, unknown>) => {
      const result = execute(
        current,
        { date, key: randomUUID(), ...command },
        correctionActor,
      );
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        correctionBusiness,
        correctionOwner,
        current.revision,
        JSON.stringify(result.state),
      ]);
      current = result.state;
      return result.sourceId;
    };
    const material = await save({
      type: "material",
      name: "Tahu Putih",
      unit: "unit",
    });
    const opening = await save({
      type: "openingMaterial",
      materialId: material,
      qty: "10",
      value: 10000,
      reason: "Hitungan awal",
    });
    const original = structuredClone(current.movements[0]);
    await save({
      type: "openingMaterial",
      ...openingCorrectionInput(current, opening),
      qty: "12",
      value: 18000,
      reason: "Jumlah awal keliru",
    });
    const stored = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [correctionBusiness, correctionOwner],
    );
    expect(stored.rows[0].state.materials[0]).toMatchObject({
      qty: "12",
      value: 18000,
    });
    expect(stored.rows[0].state.movements[0]).toEqual(original);
    expect(stored.rows[0].state.movements).toHaveLength(3);
    expect(
      stored.rows[0].state.operations.at(-1)?.openingCorrection,
    ).toMatchObject({
      sourceId: opening,
      previousQty: "10",
      previousValue: 10000,
      qty: "12",
      value: 18000,
    });
    expect(stored.rows[0].state.ledger).toEqual([]);
    const next = execute(
      current,
      {
        type: "openingMaterial",
        ...openingCorrectionInput(current, opening),
        qty: "11",
        value: 15000,
        reason: "Koreksi kedua",
        date,
        key: randomUUID(),
      },
      correctionActor,
    ).state;
    const forgedOperator = structuredClone(next);
    forgedOperator.operations.at(-1)!.actorId = correctionOperator;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        correctionBusiness,
        correctionOperator,
        current.revision,
        JSON.stringify(forgedOperator),
      ]),
    ).rejects.toThrow("owner_required");
    const corrupted = structuredClone(next);
    corrupted.movements[0].qty = "9";
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        correctionBusiness,
        correctionOwner,
        current.revision,
        JSON.stringify(corrupted),
      ]),
    ).rejects.toThrow("immutable");
    const unchanged = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [correctionBusiness, correctionOwner],
    );
    expect(unchanged.rows[0].state).toEqual(stored.rows[0].state);
    // Simulate the owner's direct deletion outside application workflows.
    await db.query(
      "delete from public.inventory_movements where business_id=$1",
      [correctionBusiness],
    );
    const damaged = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [correctionBusiness, correctionOwner],
    );
    current = damaged.rows[0].state;
    const recovery = await save({
      type: "openingMaterial",
      ...openingRecoveryInput(current, material),
      reason: "Pulihkan riwayat yang dihapus manual",
    });
    const recovered = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [correctionBusiness, correctionOwner],
    );
    expect(recovered.rows[0].state.materials[0]).toMatchObject({
      qty: "12",
      value: 18000,
    });
    expect(recovered.rows[0].state.movements).toHaveLength(1);
    expect(recovered.rows[0].state.operations.at(-1)?.openingRecovery).toBe(
      true,
    );
    await save({
      type: "openingMaterial",
      ...openingCorrectionInput(current, recovery),
      openingDate: addDays(date, -1),
      reason: "Tanggal stok awal dikoreksi",
    });
    const redated = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [correctionBusiness, correctionOwner],
    );
    expect(redated.rows[0].state.movements).toHaveLength(3);
    expect(redated.rows[0].state.movements[0]).toEqual(
      recovered.rows[0].state.movements[0],
    );
    expect(redated.rows[0].state.movements[1].reversalOf).toBe(
      redated.rows[0].state.movements[0].id,
    );
    expect(redated.rows[0].state.movements[2].date).toBe(addDays(date, -1));
    expect(redated.rows[0].state.materials[0]).toMatchObject({
      qty: "12",
      value: 18000,
    });
    expect(redated.rows[0].state.ledger).toEqual([]);
  });
  it("round-trips the confirmed catalog and template without cash or stock", async () => {
    const catalogBusiness = randomUUID(),
      catalogOwner = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [catalogOwner]);
    await db.query("select public.bootstrap_business($1,$2,$3)", [
      catalogBusiness,
      catalogOwner,
      "Katalog uji",
    ]);
    const catalogActor = {
      ...actor,
      id: catalogOwner,
      businessId: catalogBusiness,
    };
    let catalog = emptyState(catalogBusiness);
    for (const target of ownerCatalogTargets()) {
      const command = catalogCommand(catalog, target, date);
      if (!command) continue;
      const next = execute(catalog, command, catalogActor).state;
      assertCatalogOnly(catalog, next);
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        catalogBusiness,
        catalogOwner,
        catalog.revision,
        JSON.stringify(next),
      ]);
      catalog = next;
    }
    const read = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [catalogBusiness, catalogOwner],
    );
    const stored = read.rows[0].state;
    expect(stored.products).toEqual(catalog.products);
    expect(stored.materials).toEqual(catalog.materials);
    expect(stored.outlets).toEqual(catalog.outlets);
    expect(stored.drafts).toEqual(catalog.drafts);
    expect(stored.materials[0]).toMatchObject({
      referencePrice: 1250,
      qty: "0",
      value: 0,
    });
    expect(stored.ledger).toEqual([]);
    expect(stored.movements).toEqual([]);
    expect(
      ownerCatalogTargets().every(
        (t) => catalogCommand(stored, t, date) === null,
      ),
    ).toBe(true);
    const existing = stored.materials[0];
    const registration = execute(
      catalog,
      {
        type: "templateMaterials",
        date,
        key: randomUUID(),
        items: [
          { name: existing.name, unit: "kg", referencePrice: 1 },
          { name: "Bahan template baru", unit: "unit", referencePrice: 900 },
        ],
      },
      catalogActor,
    );
    await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
      catalogBusiness,
      catalogOwner,
      catalog.revision,
      JSON.stringify(registration.state),
    ]);
    const registered = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [catalogBusiness, catalogOwner],
    );
    expect(registered.rows[0].state.materials[0]).toEqual(existing);
    expect(registered.rows[0].state.materials).toHaveLength(10);
    expect(registered.rows[0].state.materials.at(-1)).toMatchObject({
      name: "Bahan template baru",
      qty: "0",
      value: 0,
      referencePrice: 900,
    });
    expect(registered.rows[0].state.ledger).toEqual([]);
    const registeredState = registered.rows[0].state;
    const purchase = execute(
      registeredState,
      {
        type: "purchase",
        date,
        key: randomUUID(),
        credit: true,
        dueDate: "",
        lines: [{ materialId: existing.id, qty: "1", amount: 1250 }],
      },
      catalogActor,
    );
    await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
      catalogBusiness,
      catalogOwner,
      registeredState.revision,
      JSON.stringify(purchase.state),
    ]);
    const purchased = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [catalogBusiness, catalogOwner],
    );
    expect(purchased.rows[0].state.purchases[0].supplier).toBeUndefined();
    expect(purchased.rows[0].state.debts[0]).toMatchObject({
      principal: 1250,
      source: purchase.sourceId,
      creditor: `Pembelian bahan · #${purchase.sourceId.slice(0, 8)}`,
    });
    expect(purchased.rows[0].state.ledger).toEqual([]);
    let current = purchased.rows[0].state;
    const saveAndRead = async (command: Record<string, unknown>) => {
      const next = execute(
        current,
        { date, key: randomUUID(), ...command },
        catalogActor,
      );
      await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        catalogBusiness,
        catalogOwner,
        current.revision,
        JSON.stringify(next.state),
      ]);
      const saved = await db.query<{ state: State }>(
        "select public.read_business($1,$2) as state",
        [catalogBusiness, catalogOwner],
      );
      current = saved.rows[0].state;
      return next.sourceId;
    };
    await saveAndRead({
      type: "production",
      quantityOnly: true,
      inputs: [],
      directCost: 0,
      estimated: false,
      outputs: [
        { productId: current.products[0].id, qty: 20, expiresOn: date },
      ],
    });
    expect(current.lots[0]).toMatchObject({ uncosted: true, ready: 20 });
    expect(current.batches[0]).toMatchObject({ uncosted: true, inputs: [] });
    expect(current.materials[0]).toMatchObject({ qty: "1", value: 1250 });
    const counts = [
      {
        materialId: existing.id,
        remainingQty: "0.25",
        expectedQty: "1",
        expectedValue: 1250,
      },
    ];
    const countSource = await saveAndRead({
      type: "purchase",
      credit: true,
      dueDate: "",
      materialCounts: counts,
      lines: [{ materialId: existing.id, qty: "0.75", amount: 938 }],
    });
    expect(current.materials[0]).toMatchObject({
      qty: "1",
      value: 1250,
      lastCountSource: countSource,
      lastCountedAt: date,
    });
    expect(current.operations.at(-1)?.materialCount?.items[0]).toMatchObject({
      usedQty: "0.75",
      usedCost: 938,
      remainingValue: 312,
    });
    expect(
      current.movements
        .filter((move) => move.source === countSource)
        .map((move) => move.to),
    ).toEqual(["material_use", "warehouse"]);
    expect(current.ledger).toEqual([]);
    expect(() =>
      execute(
        current,
        {
          type: "purchase",
          date,
          key: randomUUID(),
          credit: true,
          dueDate: "",
          materialCounts: counts,
          lines: [],
        },
        catalogActor,
      ),
    ).toThrow("berubah");
    const purchasesBefore = current.purchases.length;
    await saveAndRead({
      type: "purchase",
      credit: false,
      dueDate: "",
      lines: [],
      materialCounts: [
        { ...counts[0], expectedCountSource: countSource, remainingQty: "1" },
      ],
    });
    expect(current.purchases).toHaveLength(purchasesBefore);
    expect(current.ledger).toEqual([]);
    const oldUnit = current.products[0].unit,
      unit =
        oldUnit === oldUnit.toUpperCase()
          ? oldUnit.toLowerCase()
          : oldUnit.toUpperCase(),
      stockBeforeLabelChange = structuredClone(current.lots);
    await saveAndRead({ type: "product", ...current.products[0], unit });
    expect(current.products[0].unit).toBe(unit);
    expect(current.operations.at(-1)?.productUnitCorrection).toEqual({
      productId: current.products[0].id,
      previousUnit: oldUnit,
      unit,
    });
    expect(current.lots).toEqual(stockBeforeLabelChange);
    expect(current.audit.at(-1)?.reason).toContain("tidak dikonversi");
    const lotId = current.lots[0].id,
      originalBatches = structuredClone(current.batches),
      staleCorrection = productionStockCorrectionInput(current, lotId)!;
    await saveAndRead({
      type: "delivery",
      outletId: current.outlets[0].id,
      lines: [{ lotId, qty: 5, price: 2200 }],
    });
    const correction = {
      type: "openingStock",
      ...productionStockCorrectionInput(current, lotId)!,
      qty: 100,
      reason: "Salah input hasil produksi",
    };
    expect(() =>
      execute(
        current,
        {
          ...correction,
          ...staleCorrection,
          qty: 100,
          date,
          key: randomUUID(),
        },
        catalogActor,
      ),
    ).toThrow("berubah");
    const correctionSource = await saveAndRead(correction);
    expect(current.lots[0]).toMatchObject({ qty: 100, ready: 95 });
    expect(current.batches).toEqual(originalBatches);
    expect(current.operations.at(-1)?.productionStockCorrection).toMatchObject({
      lotId,
      previousQty: 20,
      qty: 100,
      previousReady: 15,
      ready: 95,
    });
    expect(
      current.movements.filter((move) => move.source === correctionSource),
    ).toMatchObject([
      { from: "stock_correction", to: "warehouse", qty: "80", cost: 0 },
    ]);
    expect(current.ledger).toEqual([]);
    const catalogOperator = randomUUID();
    await db.query("insert into auth.users(id) values($1)", [catalogOperator]);
    await db.query(
      "insert into public.memberships(business_id,user_id,role) values($1,$2,'operator')",
      [catalogBusiness, catalogOperator],
    );
    const forged = execute(
      current,
      {
        ...correction,
        ...productionStockCorrectionInput(current, lotId),
        qty: 110,
        date,
        key: randomUUID(),
      },
      catalogActor,
    ).state;
    forged.operations.at(-1)!.actorId = catalogOperator;
    await expect(
      db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
        catalogBusiness,
        catalogOperator,
        current.revision,
        JSON.stringify(forged),
      ]),
    ).rejects.toThrow("owner_required");
    const afterRejection = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [catalogBusiness, catalogOwner],
    );
    expect(afterRejection.rows[0].state.lots[0]).toMatchObject({
      qty: 100,
      ready: 95,
    });
    const beforeDaily = structuredClone(current);
    await saveAndRead({
      type: "purchase",
      dailyOnly: true,
      credit: true,
      dueDate: "",
      lines: [{ materialId: existing.id, qty: "140", amount: 140000 }],
    });
    await saveAndRead({
      type: "purchase",
      date: today(),
      dailyOnly: true,
      credit: true,
      dueDate: "",
      lines: [{ materialId: existing.id, qty: "10", amount: 10000 }],
    });
    expect(current.materials).toEqual(beforeDaily.materials);
    expect(current.movements).toEqual(beforeDaily.movements);
    expect(current.purchases.slice(0, beforeDaily.purchases.length)).toEqual(
      beforeDaily.purchases,
    );
    expect(
      current.purchases.slice(-2).every((purchase) => purchase.dailyOnly),
    ).toBe(true);
    expect(dailyMaterialPurchases(current, today()).materials[0]).toMatchObject(
      { qty: "10", amount: 10000 },
    );
    expect(dailyMaterialPurchases(current, addDays(today(), 1)).total).toBe(0);
    expect(current.ledger).toEqual([]);
  });
  it("rejects new fund plans at the database boundary", async () => {
    const result = execute(
      state,
      {
        type: "plan",
        date,
        key: randomUUID(),
        name: "Retired plan",
        amount: 1000,
        category: "operating",
        mandatory: true,
        debtId: "",
        pocketId: "",
      },
      actor,
    );
    await expect(commit(result.state)).rejects.toThrow("fund_plans_removed");
    expect(state.plans).toHaveLength(0);
  });
  it("applies migration and atomically posts account + opening ledger", async () => {
    const id = await post({
      type: "account",
      name: "Kas",
      kind: "cash",
      protected: false,
      opening: 1000000,
    });
    const rows = await db.query<{ sum: string }>(
      "select sum(amount) from public.ledger_entries where account_id=$1",
      [id],
    );
    expect(Number(rows.rows[0].sum)).toBe(1000000);
    const read = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [business, owner],
    );
    expect(read.rows[0].state.revision).toBe(1);
    expect(read.rows[0].state.accounts[0].name).toBe("Kas");
  });
  it("rejects stale versions without partial writes", async () => {
    const before = state.revision,
      next = execute(
        state,
        {
          type: "material",
          name: "Tahu",
          unit: "pcs",
          date,
          key: randomUUID(),
        },
        actor,
      ).state;
    await expect(commit(next, before - 1)).rejects.toThrow("revision_conflict");
    const count = await db.query<{ count: string }>(
      "select count(*) from public.materials where business_id=$1",
      [business],
    );
    expect(Number(count.rows[0].count)).toBe(0);
  });
  it("rolls back linked account and ledger rows if a database constraint fails", async () => {
    const result = execute(
      state,
      {
        type: "account",
        name: "Invalid",
        kind: "cash",
        protected: false,
        opening: 100,
        date,
        key: randomUUID(),
      },
      actor,
    );
    result.state.ledger.at(-1)!.amount = -100;
    await expect(commit(result.state)).rejects.toThrow("negative_cash_balance");
    const accounts = await db.query<{ count: string }>(
      "select count(*) from public.accounts where business_id=$1",
      [business],
    );
    expect(Number(accounts.rows[0].count)).toBe(1);
    const rev = await db.query<{ revision: number }>(
      "select revision from public.businesses where id=$1",
      [business],
    );
    expect(Number(rev.rows[0].revision)).toBe(state.revision);
  });
  it("persists the production → distribution → reconciliation → cash vertical slice", async () => {
    const accountId = state.accounts[0].id,
      product = await post({
        type: "product",
        name: "Tahu Bakso",
        unit: "pcs",
        price: 2200,
      }),
      material = await post({
        type: "material",
        name: "Bahan",
        unit: "siklus",
      }),
      outlet = await post({
        type: "outlet",
        name: "Lapak",
        contact: "",
        schedule: "",
        prices: {},
      });
    await post({
      type: "purchase",
      supplier: "Pemasok",
      credit: false,
      accountId,
      dueDate: "",
      lines: [{ materialId: material, qty: "5", amount: 100000 }],
    });
    await post({
      type: "production",
      inputs: [{ materialId: material, qty: "5" }],
      outputs: [
        { productId: product, qty: 100, cost: 100000, expiresOn: today() },
      ],
      directCost: 0,
      estimated: false,
      note: "",
    });
    const delivery = await post({
      type: "delivery",
      outletId: outlet,
      lines: [{ lotId: state.lots[0].id, qty: 100, price: 2200 }],
      note: "",
    });
    await post({
      type: "reconcile",
      date: today(),
      deliveryId: delivery,
      salesDate: date,
      receiptDate: today(),
      lines: [
        {
          lineId: state.deliveries[0].lines[0].id,
          sold: 85,
          returned: 12,
          damaged: 3,
          remaining: 0,
          saleable: true,
        },
      ],
      receipt: 150000,
      accountId,
      note: "",
    });
    const results = await db.query<{ amount: string; cost: string }>(
      "select amount,cost from public.sales where business_id=$1",
      [business],
    );
    expect(Number(results.rows[0].amount)).toBe(187000);
    expect(Number(results.rows[0].cost)).toBe(85000);
    const line = await db.query<{
      sold: string;
      returned: string;
      damaged: string;
    }>(
      "select sold,returned,damaged from public.distribution_lines where business_id=$1",
      [business],
    );
    expect(Number(line.rows[0].returned)).toBe(12);
    const inputs = await db.query<{ count: string }>(
      "select count(*) from public.production_inputs",
    );
    expect(Number(inputs.rows[0].count)).toBe(1);
    const read = await db.query<{ state: State }>(
      "select public.read_business($1,$2) as state",
      [business, owner],
    );
    expect(read.rows[0].state).toEqual({
      ...state,
      businessName: state.businessName,
    });
  });
  it("database rejects mutation of posted sales and cross-business foreign keys", async () => {
    const bad = execute(
      state,
      {
        type: "material",
        date: today(),
        key: randomUUID(),
        name: "Uji",
        unit: "pcs",
      },
      actor,
    ).state;
    bad.sales[0].amount = 1;
    await expect(commit(bad)).rejects.toThrow("posted_record_immutable");
    const foreign = execute(
      state,
      {
        type: "delivery",
        outletId: state.outlets[0].id,
        date: today(),
        key: randomUUID(),
        lines: [{ lotId: state.lots[0].id, qty: 1, price: 2200 }],
        note: "",
      },
      actor,
    ).state;
    foreign.deliveries.at(-1)!.outletId = randomUUID();
    await expect(commit(foreign)).rejects.toThrow(/foreign key/);
  });
  it("service RPC rechecks membership even with a supplied actor id", async () => {
    await expect(
      db.query("select public.read_business($1,$2)", [business, other]),
    ).rejects.toThrow("business_access_denied");
    await expect(
      commit({ ...state, revision: state.revision + 1 }, state.revision, other),
    ).rejects.toThrow("business_access_denied");
  });
  it("authenticated callers cannot directly invoke service-only commit or read", async () => {
    await db.exec("set role authenticated");
    try {
      await expect(
        db.query("select public.read_business($1,$2)", [business, owner]),
      ).rejects.toThrow("permission denied");
      await expect(
        db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
          business,
          owner,
          state.revision,
          JSON.stringify(state),
        ]),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("reset role");
    }
  });
  it("RLS denies cross-business reads and unauthorized direct writes", async () => {
    await db.exec("set role authenticated");
    try {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        other,
      ]);
      const rows = await db.query(
        "select * from public.accounts where business_id=$1",
        [business],
      );
      expect(rows.rows).toHaveLength(0);
      await expect(
        db.query(
          "insert into public.accounts(id,business_id,ordinal,record) values($1,$2,0,$3::jsonb)",
          [randomUUID(), business, "{}"],
        ),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("reset role");
    }
  });
  it("persists the owner's recurring policy without changing cash", async () => {
    const before = state.ledger.length;
    await post({ type: "recurringImport" });
    expect(state.recurringRules).toHaveLength(17);
    expect(state.ledger).toHaveLength(before);
    const result = await db.query<{ n: string }>(
      "select count(*) n from public.recurring_rules where business_id=$1",
      [business],
    );
    expect(Number(result.rows[0].n)).toBe(17);
  });
  it("enforces attendance and a single cash posting in the recurring payment transaction", async () => {
    const rule = state.recurringRules.find((r) => r.code.endsWith("-emy"))!;
    await post({
      type: "attendance",
      ruleId: rule.id,
      status: "present",
      note: "Hadir",
    });
    await post({
      type: "recurringPay",
      ruleId: rule.id,
      chargeDate: date,
      amount: 60000,
      accountId: state.accounts[0].id,
      classification: "expense",
      confirmDate: false,
      note: "Bayaran",
    });
    const last = state.recurringPayments.at(-1)!;
    const ledger = await db.query<{ total: string }>(
      "select sum(amount) total from public.ledger_entries where source_id=$1",
      [last.source],
    );
    expect(Number(ledger.rows[0].total)).toBe(-60000);
    const forged = execute(
      state,
      {
        type: "material",
        date,
        key: randomUUID(),
        name: "Uji rollback",
        unit: "pcs",
      },
      actor,
    ).state;
    forged.attendance.find((a) => a.ruleId === rule.id)!.status = "absent";
    await expect(commit(forged)).rejects.toThrow(
      "absent_employee_cannot_be_paid",
    );
  });
  it("posts net Mama Titik cash and non-cash offset with correct combined receivables", async () => {
    const rule = state.recurringRules.find(
        (r) => r.method === "outlet_offset",
      )!,
      productId = state.products[0].id,
      accountId = state.accounts[0].id;
    const lot = await post({
      type: "openingStock",
      productId,
      qty: 50,
      value: 50000,
      estimated: false,
      expiresOn: today(),
      reason: "Lot uji potongan",
    });
    const deliveryId = await post({
      type: "delivery",
      outletId: rule.outletId,
      lines: [{ lotId: lot, qty: 50, price: 2200 }],
      note: "",
    });
    const d = state.deliveries.find((d) => d.id === deliveryId)!;
    await post({
      type: "reconcile",
      date: today(),
      deliveryId,
      salesDate: date,
      receiptDate: today(),
      lines: [
        {
          lineId: d.lines[0].id,
          sold: 50,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
      receipt: 60000,
      accountId,
      note: "Potongan",
      deduction: { ruleId: rule.id, chargeDate: today(), amount: 50000 },
    });
    const offset = state.offsets.at(-1)!,
      sale = state.sales.at(-1)!;
    const rows = await db.query<{ amount: string }>(
      "select amount from public.outlet_offsets where id=$1",
      [offset.id],
    );
    expect(Number(rows.rows[0].amount)).toBe(50000);
    const paid =
      state.allocations
        .filter((a) => a.saleId === sale.id)
        .reduce((n, a) => n + a.amount, 0) +
      state.offsetAllocations
        .filter((a) => a.saleId === sale.id)
        .reduce((n, a) => n + a.amount, 0);
    expect(paid).toBe(110000);
    const forged = execute(
      state,
      {
        type: "material",
        date,
        key: randomUUID(),
        name: "Uji batas offset",
        unit: "pcs",
      },
      actor,
    ).state;
    forged.offsetAllocations.push({
      id: randomUUID(),
      offsetId: offset.id,
      saleId: sale.id,
      amount: 1,
    });
    await expect(commit(forged)).rejects.toThrow("offset_overallocated");
  });
  it("persists confirmed schedules and protects their bounds in PostgreSQL", async () => {
    const count = state.ledger.length;
    await post({ type: "recurringOwnerSchedule" });
    expect(state.ledger).toHaveLength(count);
    const saved = await db.query<{ record: Record<string, unknown> }>(
      "select record from public.recurring_rules where business_id=$1 and code='owner-20261229-faza'",
      [business],
    );
    expect(saved.rows[0].record).toMatchObject({
      frequency: "interval",
      intervalDays: 5,
      anchorDate: "2027-01-12",
    });
    const forged = execute(
      state,
      {
        type: "material",
        date,
        key: randomUUID(),
        name: "Schedule constraint test",
        unit: "pcs",
      },
      actor,
    ).state;
    forged.recurringRules.find((r) => r.code.endsWith("-faza"))!.intervalDays =
      0;
    await expect(commit(forged)).rejects.toThrow("recurring_interval_valid");
    const mismatch = structuredClone(forged);
    mismatch.recurringRules.find((r) =>
      r.code.endsWith("-faza"),
    )!.intervalDays = 5;
    mismatch.recurringRules.find((r) => r.code.endsWith("-btpn"))!.anchorDate =
      "2027-01-05";
    await expect(commit(mismatch)).rejects.toThrow("recurring_anchor_weekday");
  });
  it("RPC rejects operator attempts to apply owner schedules", async () => {
    const forged = execute(
      state,
      {
        type: "material",
        date,
        key: randomUUID(),
        name: "Owner authorization check",
        unit: "pcs",
      },
      actor,
    ).state;
    forged.operations.at(-1)!.type = "recurringOwnerSchedule";
    forged.operations.at(-1)!.actorId = operator;
    await expect(commit(forged, state.revision, operator)).rejects.toThrow(
      "owner_required",
    );
  });
  it("posts a linked final installment once and settles both records", async () => {
    const rule = state.recurringRules.find((r) => r.code.endsWith("-motor"))!;
    await post({
      type: "debtBalanceSet",
      debtId: rule.debtId,
      principal: 10000,
      interest: 0,
      fees: 0,
    });
    const accountId = state.accounts.find((a) => !a.protected)!.id;
    const sourceId = await post({
      type: "recurringPay",
      ruleId: rule.id,
      chargeDate: date,
      amount: 10000,
      accountId,
    });
    const entries = await db.query<{ amount: string }>(
      "select amount from public.ledger_entries where business_id=$1 and source_id=$2",
      [business, sourceId],
    );
    expect(entries.rows.map((r) => Number(r.amount))).toEqual([-10000]);
    const dp = state.debtPayments.find((p) => p.id === sourceId)!;
    expect(dp).toMatchObject({
      principal: 10000,
      amount: 10000,
      allocation: "applied",
    });
    expect(state.recurringRules.find((r) => r.id === rule.id)?.status).toBe(
      "settled",
    );
    expect(state.debts.find((d) => d.id === rule.debtId)).toMatchObject({
      status: "settled",
      principal: 0,
    });
  });
  it("rolls back mismatched linked payments and a second cash posting", async () => {
    const otherAccount = await post({
      type: "account",
      name: "Kas uji kedua",
      kind: "cash",
      protected: false,
      opening: 100000,
    });
    const rule = state.recurringRules.find((r) => r.code.endsWith("-alat"))!,
      accountId = state.accounts.find((a) => !a.protected)!.id;
    const result = execute(
      state,
      {
        type: "recurringPay",
        ruleId: rule.id,
        chargeDate: date,
        date,
        amount: 20000,
        accountId,
        key: randomUUID(),
      },
      actor,
    );
    const mismatch = structuredClone(result.state);
    mismatch.debtPayments.at(-1)!.amount += 1;
    await expect(commit(mismatch)).rejects.toThrow("linked_payment_mismatch");
    const duplicate = structuredClone(result.state);
    duplicate.ledger.push({
      ...duplicate.ledger.at(-1)!,
      id: randomUUID(),
      accountId: otherAccount,
      category: "debt_payment",
    });
    await expect(commit(duplicate)).rejects.toThrow("duplicate_linked_cash");
    const missing = structuredClone(result.state);
    missing.debtPayments.pop();
    await expect(commit(missing)).rejects.toThrow("missing_debt_payment");
  });
  it("linked debt references cannot cross businesses", async () => {
    const foreign = randomUUID();
    await db.query(
      "insert into public.debts(id,business_id,ordinal,record) values($1,$2,1,$3::jsonb)",
      [
        foreign,
        second,
        JSON.stringify({ id: foreign, principal: 1000, interest: 0, fees: 0 }),
      ],
    );
    const forged = execute(
      state,
      {
        type: "material",
        name: "Foreign link test",
        unit: "pcs",
        date,
        key: randomUUID(),
      },
      actor,
    ).state;
    forged.recurringRules.find((r) => r.code.endsWith("-alat"))!.debtId =
      foreign;
    await expect(commit(forged)).rejects.toThrow("recurring_debt_business_fk");
  });
  it("persists a future recurring start without posting future cash", async () => {
    const rule = state.recurringRules.find((r) =>
      r.code.endsWith("-pkk-seduri"),
    )!;
    const future = addDays(today(), 2),
      before = structuredClone(state.ledger);
    await post({
      ...rule,
      type: "recurringRule",
      date: today(),
      effectiveFrom: future,
    });
    const saved = await db.query<{
      record: { effectiveFrom: string; scheduleFrom: string };
    }>(
      "select record from public.recurring_rules where business_id=$1 and id=$2",
      [business, rule.id],
    );
    expect(saved.rows[0].record).toMatchObject({
      effectiveFrom: future,
      scheduleFrom: future,
    });
    expect(state.ledger).toEqual(before);
  });
  it.each(["new", "standalone", "sameReceipt"])(
    "corrects a gross Mama Titik receipt through append-only entries (payment source: %s)",
    async (paymentMode) => {
      const reuseExisting = paymentMode !== "new";
      const correctionBusiness = randomUUID(),
        correctionOwner = randomUUID(),
        correctionOperator = randomUUID();
      await db.query("insert into auth.users(id) values($1),($2)", [
        correctionOwner,
        correctionOperator,
      ]);
      await db.query("select public.bootstrap_business($1,$2,$3)", [
        correctionBusiness,
        correctionOwner,
        "Koreksi setoran uji",
      ]);
      await db.query(
        "insert into public.memberships(business_id,user_id,role) values($1,$2,'operator')",
        [correctionBusiness, correctionOperator],
      );
      const correctionActor: Actor = {
        id: correctionOwner,
        businessId: correctionBusiness,
        role: "owner",
      };
      let current = emptyState(correctionBusiness);
      const save = async (command: Record<string, unknown>) => {
        const result = execute(
          current,
          { date: today(), key: randomUUID(), ...command },
          correctionActor,
        );
        await db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
          correctionBusiness,
          correctionOwner,
          current.revision,
          JSON.stringify(result.state),
        ]);
        current = (
          await db.query<{ state: State }>(
            "select public.read_business($1,$2) as state",
            [correctionBusiness, correctionOwner],
          )
        ).rows[0].state;
        return result.sourceId;
      };
      await save({ type: "recurringImport" });
      const mama = current.recurringRules.find((rule) =>
        rule.code.endsWith("-mama-titik"),
      )!;
      const accountId = await save({
        type: "account",
        name: "Kas setoran",
        kind: "cash",
        opening: 0,
        protected: false,
      });
      const invoice = await save({
        type: "openingReceivable",
        outletId: mama.outletId,
        amount: reuseExisting ? 223500 : 173500,
        reason: "Tagihan yang sudah tercatat",
      });
      if (paymentMode === "standalone")
        await save({
          type: "recurringPay",
          ruleId: mama.id,
          chargeDate: today(),
          amount: 50000,
        });
      await save({
        type: "receipt",
        outletId: mama.outletId,
        accountId,
        amount: 223500,
        ...(paymentMode === "sameReceipt"
          ? {
              deduction: {
                ruleId: mama.id,
                chargeDate: today(),
                amount: 50000,
              },
            }
          : {}),
      });
      const receiptId = current.receipts[0].id;
      if (paymentMode !== "sameReceipt")
        await save({
          type: "allocate",
          receiptId,
          saleId: invoice,
          amount: 173500,
        });
      const before = structuredClone(current),
        command = {
          type: "recurringPay",
          ...receiptDeductionCorrectionInput(current, receiptId)!,
        };
      const forged = execute(
        current,
        { ...command, date: today(), key: randomUUID() },
        correctionActor,
      ).state;
      forged.operations.at(-1)!.actorId = correctionOperator;
      await expect(
        db.query("select public.commit_business($1,$2,$3,$4::jsonb)", [
          correctionBusiness,
          correctionOperator,
          current.revision,
          JSON.stringify(forged),
        ]),
      ).rejects.toThrow("owner_required");
      await save(command);
      expect(current.receipts).toEqual(before.receipts);
      expect(current.allocations).toEqual(before.allocations);
      expect(receiptNet(current, receiptId)).toBe(173500);
      expect(receiptDeducted(current, receiptId)).toBe(50000);
      expect(receiptFree(current, receiptId)).toBe(0);
      expect(current.ledger.at(-1)).toMatchObject({
        receiptId,
        amount: -50000,
        category: "receipt_adjustment",
      });
      expect(
        current.operations.at(-1)?.receiptDeductionCorrection,
      ).toMatchObject({ receiptId, previousAmount: 223500, netAmount: 173500 });
      expect(current.recurringPayments.at(-1)).toMatchObject({
        amount: 50000,
        method: "outlet_offset",
      });
      if (reuseExisting) {
        expect(current.recurringPayments).toEqual(before.recurringPayments);
        expect(current.debtPayments).toEqual(before.debtPayments);
        expect(current.offsets).toEqual(before.offsets);
        expect(current.ledger.at(-1)?.offsetIds).toEqual([
          before.offsets[0].id,
        ]);
      }
      const cash = await db.query<{ amount: string }>(
        "select sum(amount) amount from public.ledger_entries where business_id=$1",
        [correctionBusiness],
      );
      expect(Number(cash.rows[0].amount)).toBe(173500);
      if (paymentMode === "sameReceipt") {
        const ordinaryOutlet = await save({
          type: "outlet",
          name: "Lapak lain",
          contact: "",
          schedule: "",
          prices: {},
        });
        const tagihan = await save({
          type: "openingReceivable",
          outletId: ordinaryOutlet,
          amount: 17600,
          reason: "Tagihan lapak lain",
        });
        await save({
          type: "receipt",
          outletId: ordinaryOutlet,
          accountId,
          amount: 17600,
          receiptBasis: "gross",
          autoAllocate: true,
        });
        const latestReceipt = current.receipts.at(-1)!;
        expect(receiptFree(current, latestReceipt.id)).toBe(0);
        expect(current.allocations.at(-1)).toMatchObject({
          receiptId: latestReceipt.id,
          saleId: tagihan,
          amount: 17600,
        });
        expect(current.recurringPayments).toEqual(before.recurringPayments);
        expect(current.offsets).toEqual(before.offsets);
      }
    },
  );
  it("operator RLS hides debt records but allows operational records", async () => {
    await post({
      type: "debt",
      creditor: "Secret",
      principal: 100000,
      interest: 0,
      fees: 0,
      dueDate: "",
      minimum: 0,
      operatingImpact: null,
      risk: null,
      interestFactor: null,
      commitment: null,
      criticalReason: "",
      allowExtra: false,
      terms: "",
    });
    await db.exec("set role authenticated");
    try {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        operator,
      ]);
      expect((await db.query("select * from public.debts")).rows).toHaveLength(
        0,
      );
      expect(
        (await db.query("select * from public.products")).rows.length,
      ).toBeGreaterThan(0);
    } finally {
      await db.exec("reset role");
    }
  });
});
