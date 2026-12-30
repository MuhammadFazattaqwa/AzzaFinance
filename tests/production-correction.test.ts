import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import {
  productionStockCorrection,
  productionStockCorrectionInput,
} from "@/features/production/stock-correction";

function fixture(costed = false) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>, by = actor) => {
    const result = execute(
      state,
      { date: today(), key: randomUUID(), ...command },
      by,
    );
    state = result.state;
    return result;
  };
  const product = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  }).sourceId;
  if (costed)
    post({
      type: "openingStock",
      date: addDays(today(), -1),
      productId: product,
      qty: 20,
      value: 100000,
      estimated: false,
      expiresOn: addDays(today(), 2),
      reason: "Stok awal",
    });
  else
    post({
      type: "production",
      date: addDays(today(), -1),
      quantityOnly: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs: [
        { productId: product, qty: 20, expiresOn: addDays(today(), 2) },
      ],
    });
  const lotId = state.lots[0].id;
  const outlet = post({
    type: "outlet",
    name: "Lapak uji",
    contact: "",
    schedule: "",
    prices: {},
  }).sourceId;
  const input = () => productionStockCorrectionInput(state, lotId)!;
  const correct = (
    qty: number,
    extra: Record<string, unknown> = {},
    by = actor,
  ) =>
    post(
      {
        type: "openingStock",
        ...input(),
        qty,
        reason: "Salah input jumlah",
        ...extra,
      },
      by,
    );
  return {
    get state() {
      return state;
    },
    actor,
    post,
    product,
    lotId,
    outlet,
    input,
    correct,
  };
}

describe("Audited production quantity correction", () => {
  it("increases and decreases finished quantity without rewriting the original production or cash", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    const first = f.correct(100);
    expect(f.state.lots[0]).toMatchObject({
      qty: 100,
      ready: 100,
      uncosted: true,
    });
    expect(f.state.operations.at(-1)?.productionStockCorrection).toMatchObject({
      lotId: f.lotId,
      previousQty: 20,
      qty: 100,
      previousReady: 20,
      ready: 100,
    });
    expect(f.state.movements.at(-1)).toMatchObject({
      source: first.sourceId,
      from: "stock_correction",
      to: "warehouse",
      qty: "80",
      cost: 0,
    });
    f.correct(15);
    expect(f.state.lots[0]).toMatchObject({ qty: 15, ready: 15 });
    expect(f.state.movements.at(-1)).toMatchObject({
      from: "warehouse",
      to: "stock_correction",
      qty: "85",
      cost: 0,
    });
    for (const key of [
      "batches",
      "materials",
      "ledger",
      "sales",
      "purchases",
      "debts",
    ] as const)
      expect(f.state[key]).toEqual(before[key]);
    expect(f.state.movements.slice(0, before.movements.length)).toEqual(
      before.movements,
    );
    expect(productionStockCorrection(f.state, f.lotId).eligible).toBe(true);
  });
  it("preserves delivered stock and forbids reducing below goods already outside the warehouse", () => {
    const f = fixture();
    f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: f.lotId, qty: 8, price: 2200 }],
    });
    const before = structuredClone(f.state);
    expect(() => f.correct(7)).toThrow("minimal 8");
    expect(f.state).toEqual(before);
    f.correct(100);
    expect(f.state.lots[0]).toMatchObject({ qty: 100, ready: 92 });
    expect(f.state.deliveries).toEqual(before.deliveries);
    f.correct(8);
    expect(f.state.lots[0]).toMatchObject({ qty: 8, ready: 0 });
  });
  it("keeps sales, returns, damage and pending outlet quantities intact", () => {
    const f = fixture();
    const delivery = f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: f.lotId, qty: 8, price: 2200 }],
    }).sourceId;
    f.post({
      type: "reconcile",
      deliveryId: delivery,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 3,
          returned: 2,
          damaged: 1,
          remaining: 2,
          saleable: true,
        },
      ],
    });
    const before = structuredClone(f.state);
    expect(() => f.correct(5)).toThrow("minimal 8");
    expect(() => f.correct(7)).toThrow("minimal 8");
    f.correct(10);
    expect(f.state.lots[0]).toMatchObject({ qty: 10, ready: 4, disposed: 4 });
    for (const key of [
      "deliveries",
      "reconciliations",
      "sales",
      "losses",
      "ledger",
      "receipts",
    ] as const)
      expect(f.state[key]).toEqual(before[key]);
  });
  it("rejects stale corrections even when quantities have returned to the same values", () => {
    const f = fixture(),
      oldInput = f.input();
    f.correct(25);
    f.correct(20);
    expect(() => f.correct(30, { ...oldInput, qty: 30 })).toThrow("berubah");
  });
  it("rejects stale forms after another delivery and posts each successful correction only once", () => {
    const f = fixture(),
      oldInput = f.input();
    f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: f.lotId, qty: 1, price: 2200 }],
    });
    expect(() => f.correct(30, { ...oldInput, qty: 30 })).toThrow("berubah");
    const command = {
      type: "openingStock",
      ...f.input(),
      qty: 30,
      reason: "Koreksi jumlah",
      key: randomUUID(),
    };
    const first = f.post(command),
      before = structuredClone(f.state);
    expect(f.post(command).duplicate).toBe(true);
    expect(f.state).toEqual(before);
    expect(
      f.state.movements.filter((move) => move.source === first.sourceId),
    ).toHaveLength(1);
  });
  it("preserves total cost for unused valued stock and locks correction after costed sales", () => {
    const f = fixture(true);
    f.correct(40);
    expect(f.state.lots[0]).toMatchObject({
      qty: 40,
      ready: 40,
      totalCost: 100000,
    });
    expect(f.state.ledger).toEqual([]);
    f.post({
      type: "directSale",
      customer: "Pembeli",
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 10, price: 2200 }],
    });
    expect(f.state.sales[0].cost).toBe(25000);
    expect(productionStockCorrectionInput(f.state, f.lotId)).toBeNull();
    expect(() =>
      f.correct(50, {
        correctLotId: f.lotId,
        productId: f.product,
        value: 100000,
        estimated: false,
        expiresOn: f.state.lots[0].expiresOn,
      }),
    ).toThrow("biaya terinci");
  });
  it("rejects altered costs, no-op/zero/negative quantities, future/backdated corrections and unauthorized actors", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() => f.correct(25, { value: 1 })).toThrow("biaya");
    expect(() => f.correct(20)).toThrow("belum berubah");
    expect(() => f.correct(0)).toThrow();
    expect(() => f.correct(-1)).toThrow();
    expect(() => f.correct(25, { date: addDays(today(), 1) })).toThrow(
      "masa depan",
    );
    expect(() => f.correct(25, { date: addDays(today(), -2) })).toThrow(
      "mendahului",
    );
    expect(() => f.correct(25, {}, { ...f.actor, role: "operator" })).toThrow(
      "pemilik",
    );
    expect(f.state).toEqual(before);
  });
  it("rejects locked periods and inconsistent/missing stock history", () => {
    const f = fixture();
    f.state.periods.push({
      id: randomUUID(),
      date: addDays(today(), -1),
      status: "locked",
      reason: "Periode selesai",
    });
    expect(productionStockCorrection(f.state, f.lotId).reason).toContain(
      "dikunci",
    );
    f.state.periods.pop();
    f.state.lots[0].ready--;
    expect(productionStockCorrectionInput(f.state, f.lotId)).toBeNull();
    f.state.lots[0].ready++;
    f.state.movements = [];
    expect(productionStockCorrection(f.state, f.lotId).reason).toContain(
      "tidak lengkap",
    );
  });
});
