import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { lotStock, productStock } from "@/lib/domain/product-stock";
import {
  legacyReturnRecovery,
  legacyReturnRecoveryInput,
  assertReturnRecoveryOnly,
} from "@/features/settlements/legacy-returns";
function fixture(sent = 20) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const date = addDays(today(), -1),
    post = (c: Record<string, unknown>, as = actor) => {
      const r = execute(state, { date, key: randomUUID(), ...c }, as);
      state = r.state;
      return r.sourceId;
    };
  const product = post({
      type: "product",
      name: "Tahu Bakso",
      unit: "Biji",
      price: 2200,
    }),
    outlet = post({ type: "outlet", name: "Lapak uji", prices: {} }),
    lot = post({
      type: "openingStock",
      productId: product,
      qty: 20,
      value: 20000,
      estimated: false,
      expiresOn: date,
      reason: "Stok uji",
    });
  const delivery = post({
    type: "delivery",
    outletId: outlet,
    lines: [{ lotId: lot, qty: sent, price: 2200 }],
  });
  const reconciliation = post({
    type: "reconcile",
    deliveryId: delivery,
    salesDate: date,
    receiptDate: date,
    receipt: 0,
    lines: [
      {
        lineId: state.deliveries[0].lines[0].id,
        sold: sent - 4,
        returned: 4,
        damaged: 0,
        remaining: 0,
        saleable: true,
      },
    ],
  });
  delete state.lots[0].returnedStock; // Exact record shape of the older hosted application.
  const input = () => legacyReturnRecoveryInput(state, lot, today())!;
  const recover = (extra: Record<string, unknown> = {}, as = actor) =>
    post({ type: "openingStock", ...input(), date: today(), ...extra }, as);
  return {
    actor,
    post,
    product,
    outlet,
    lot,
    reconciliation,
    date,
    input,
    recover,
    get state() {
      return state;
    },
  };
}
describe("Evidence-based recovery of legacy return metadata", () => {
  it("restores availability without adding physical units, movements, cash, sales or changing the original reconciliation", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      key = randomUUID(),
      input = f.input();
    expect(lotStock(f.state.lots[0], today()).available).toBe(0);
    const source = f.recover({ key });
    assertReturnRecoveryOnly(before, f.state, f.lot);
    expect(f.state.lots[0]).toMatchObject({
      qty: 20,
      ready: 4,
      expiresOn: f.date,
      disposed: 16,
      returnedStock: [
        {
          source: f.reconciliation,
          qty: 4,
          receivedQty: 4,
          date: today(),
          expiresOn: today(),
        },
      ],
    });
    expect(f.state.reconciliations).toEqual(before.reconciliations);
    expect(f.state.movements).toEqual(before.movements);
    expect(f.state.operations.at(-1)?.returnStockRecovery).toEqual({
      lotId: f.lot,
      returns: [{ source: f.reconciliation, qty: 4, date: today() }],
    });
    expect(f.state.audit.at(-1)?.action).toBe("recoverLegacyReturns");
    expect(f.post({ type: "openingStock", ...input, date: today(), key })).toBe(
      source,
    );
    expect(f.state.lots[0].returnedStock).toHaveLength(1);
    expect(f.input()).toBeNull();
    f.post({
      type: "delivery",
      date: today(),
      outletId: f.outlet,
      lines: [{ lotId: f.lot, qty: 4, price: 2200 }],
    });
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(0);
    expect(legacyReturnRecovery(f.state, f.lot, today()).eligible).toBe(false);
  });
  it("does not turn undistributed old production into returned stock", () => {
    const f = fixture(16);
    expect(f.state.lots[0].ready).toBe(8);
    f.recover();
    expect(f.state.lots[0].ready).toBe(8);
    expect(lotStock(f.state.lots[0], today()).available).toBe(4);
    f.post({
      type: "production",
      date: today(),
      quantityOnly: true,
      targetStock: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs: [
        {
          productId: f.product,
          qty: 300,
          expectedReady: 4,
          expiresOn: today(),
        },
      ],
    });
    expect(f.state.lots.at(-1)?.qty).toBe(296);
    expect(productStock(f.state, f.product, today()).available).toBe(300);
  });
  it("refuses ambiguous legacy balances if units were dispatched after the original return", () => {
    const f = fixture();
    f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: f.lot, qty: 1, price: 2200 }],
    });
    expect(legacyReturnRecovery(f.state, f.lot, today()).reason).toContain(
      "Stok sudah keluar",
    );
    expect(f.input()).toBeNull();
  });
  it("requires a matching physical ledger and source return movements", () => {
    const f = fixture();
    f.state.movements = f.state.movements.filter(
      (m) => m.source !== f.reconciliation || m.to !== "warehouse",
    );
    expect(legacyReturnRecovery(f.state, f.lot, today()).reason).toContain(
      "Riwayat penerimaan",
    );
    const g = fixture();
    g.state.lots[0].ready = 3;
    expect(legacyReturnRecovery(g.state, g.lot, today()).reason).toContain(
      "Saldo fisik",
    );
  });
  it("blocks locked dates, expired use days and modern incomplete return records", () => {
    const f = fixture();
    f.state.periods.push({
      id: randomUUID(),
      date: f.date,
      status: "locked",
      reason: "Tutup hari",
    });
    expect(f.input()).toBeNull();
    const g = fixture();
    expect(
      legacyReturnRecovery(g.state, g.lot, addDays(today(), 1)).reason,
    ).toContain("hari pemakaian");
    g.state.reconciliations[0].returnPolicy = "next_day";
    expect(g.input()).toBeNull();
  });
  it("rejects stale recovery input and quantity or cost edits atomically", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() => f.recover({ qty: 21 })).toThrow("tidak boleh mengubah");
    expect(() => f.recover({ value: 123 })).toThrow("tidak boleh mengubah");
    expect(f.state).toEqual(before);
    const old = f.input();
    f.state.lots[0].estimated = true;
    expect(() =>
      f.post({ type: "openingStock", ...old, date: today() }),
    ).toThrow("Stok berubah");
  });
  it("requires an owner in the same business", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() => f.recover({}, { ...f.actor, role: "operator" })).toThrow();
    expect(() =>
      f.recover({}, { ...f.actor, businessId: randomUUID() }),
    ).toThrow();
    expect(f.state).toEqual(before);
  });
});
