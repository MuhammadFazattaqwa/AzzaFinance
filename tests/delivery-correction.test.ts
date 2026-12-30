import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import {
  deliveryEditInput,
  deliveryEditability,
} from "@/features/distribution/correction";
function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (c: Record<string, unknown>, as = actor) => {
    const r = execute(state, { date: today(), key: randomUUID(), ...c }, as);
    state = r.state;
    return r.sourceId;
  };
  const product = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  const outlet = post({ type: "outlet", name: "PAK FAIZIN", prices: {} });
  const lot = post({
    type: "openingStock",
    productId: product,
    qty: 20,
    value: 20000,
    expiresOn: today(),
    estimated: false,
    reason: "Stok uji",
  });
  const delivery = post({
    type: "delivery",
    outletId: outlet,
    lines: [{ lotId: lot, qty: 15, price: 2200 }],
  });
  const correction = (lines = [{ lotId: lot, qty: 10, price: 2200 }]) => ({
    type: "deliveryCorrection",
    ...deliveryEditInput(state, delivery)!,
    lines,
  });
  return {
    actor,
    post,
    product,
    outlet,
    lot,
    delivery,
    correction,
    get state() {
      return state;
    },
  };
}
describe("Audited delivery corrections", () => {
  it("restores unused units and keeps before/after history without changing cash or sales", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      command = { ...f.correction(), key: randomUUID() },
      id = f.post(command);
    expect(f.state.lots[0]).toEqual({ ...before.lots[0], ready: 10 });
    expect(f.state.deliveries[0]).toMatchObject({
      id: f.delivery,
      date: today(),
      outletId: f.outlet,
      lines: [{ qty: 10, price: 2200, sold: 0, returned: 0, damaged: 0 }],
    });
    expect(f.state.operations.at(-1)?.deliveryCorrection).toEqual({
      deliveryId: f.delivery,
      before: before.deliveries[0],
      after: f.state.deliveries[0],
    });
    expect(
      f.state.movements
        .filter((m) => m.source === id)
        .map((m) => [m.from, m.to, Number(m.qty)]),
    ).toEqual([
      [`outlet:${f.outlet}`, "warehouse", 15],
      ["warehouse", `outlet:${f.outlet}`, 10],
    ]);
    for (const k of [
      "ledger",
      "sales",
      "receipts",
      "reconciliations",
      "allocations",
      "debtPayments",
    ] as const)
      expect(f.state[k]).toEqual(before[k]);
    expect(f.state.movements.slice(0, before.movements.length)).toEqual(
      before.movements,
    );
    expect(f.post(command)).toBe(id);
    expect(f.state.lots[0].ready).toBe(10);
  });
  it("replaces a wrong SKU and allows reconciliation using the new line IDs", () => {
    const f = fixture(),
      p = f.post({
        type: "product",
        name: "Tahu Cabai",
        unit: "Biji",
        price: 4500,
      }),
      lot = f.post({
        type: "openingStock",
        productId: p,
        qty: 8,
        value: 8000,
        expiresOn: today(),
        estimated: false,
        reason: "Stok uji",
      });
    const oldLine = f.state.deliveries[0].lines[0].id;
    f.post(f.correction([{ lotId: lot, qty: 5, price: 4500 }]));
    expect(f.state.lots.map((l) => l.ready)).toEqual([20, 3]);
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "reconcile",
        deliveryId: f.delivery,
        salesDate: today(),
        receiptDate: today(),
        receipt: 0,
        lines: [
          {
            lineId: oldLine,
            sold: 5,
            returned: 0,
            damaged: 0,
            remaining: 0,
            saleable: false,
          },
        ],
      }),
    ).toThrow("Pengiriman sudah diubah");
    expect(f.state).toEqual(before);
    f.post({
      type: "reconcile",
      deliveryId: f.delivery,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 5,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
    });
    expect(f.state.sales[0]).toMatchObject({
      qty: 5,
      amount: 22500,
      productId: p,
    });
    expect(deliveryEditability(f.state, f.delivery).eligible).toBe(false);
  });
  it("can reduce an entirely dispatched lot even when warehouse stock is zero", () => {
    const f = fixture();
    f.post(f.correction([{ lotId: f.lot, qty: 20, price: 2200 }]));
    expect(f.state.lots[0].ready).toBe(0);
    f.post(f.correction([{ lotId: f.lot, qty: 12, price: 2200 }]));
    expect(f.state.lots[0].ready).toBe(8);
  });
  it("rejects duplicate rows that together exceed restored stock atomically", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() =>
      f.post(
        f.correction([
          { lotId: f.lot, qty: 12, price: 2200 },
          { lotId: f.lot, qty: 12, price: 2200 },
        ]),
      ),
    ).toThrow(/stok|Stok/);
    expect(f.state).toEqual(before);
  });
  it("rejects stale forms and unchanged forms", () => {
    const f = fixture(),
      stale = f.correction();
    f.post(f.correction([{ lotId: f.lot, qty: 12, price: 2200 }]));
    const before = structuredClone(f.state);
    expect(() => f.post(stale)).toThrow("Pengiriman berubah");
    expect(() =>
      f.post({
        ...f.correction(),
        lines: deliveryEditInput(f.state, f.delivery)!.lines,
      }),
    ).toThrow("Isian belum berubah");
    expect(f.state).toEqual(before);
  });
  it("requires owner, same business and installed database support", () => {
    const f = fixture(),
      c = f.correction(),
      before = structuredClone(f.state);
    expect(() => f.post(c, { ...f.actor, role: "operator" })).toThrow();
    expect(() => f.post(c, { ...f.actor, businessId: randomUUID() })).toThrow();
    expect(f.state).toEqual(before);
    delete f.state.deliveryEditing;
    expect(() => f.post(c)).toThrow("migrasi 9");
  });
  it("blocks edits after reconciliation even when only a receipt was recorded", () => {
    const f = fixture(),
      c = f.correction();
    const accountId = f.post({
      type: "account",
      name: "Kas",
      kind: "cash",
      opening: 0,
      protected: false,
    });
    f.post({
      type: "reconcile",
      deliveryId: f.delivery,
      salesDate: today(),
      receiptDate: today(),
      receipt: 1000,
      accountId,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 0,
          returned: 0,
          damaged: 0,
          remaining: 15,
          saleable: false,
        },
      ],
    });
    const before = structuredClone(f.state);
    expect(() => f.post(c)).toThrow("sudah direkonsiliasi");
    expect(f.state).toEqual(before);
  });
  it("preserves locked original dates and rejects a correction dated before shipment", () => {
    const f = fixture(),
      c = f.correction();
    expect(() => f.post({ ...c, date: addDays(today(), -1) })).toThrow(
      "sebelum tanggal pengiriman",
    );
    f.state.periods.push({
      id: randomUUID(),
      date: today(),
      status: "locked",
      reason: "Tutup hari",
    });
    expect(deliveryEditability(f.state, f.delivery).reason).toContain(
      "dikunci",
    );
    expect(() => f.post(c)).toThrow();
  });
  it("restores only the actual return buckets consumed by the original dispatch", () => {
    const f = fixture(),
      yesterday = addDays(today(), -1);
    // An inspected return is eligible beyond the original lot deadline.
    const lot = f.state.lots[0];
    lot.expiresOn = yesterday;
    lot.ready = 5;
    lot.returnedStock = [
      {
        id: randomUUID(),
        source: randomUUID(),
        date: today(),
        expiresOn: addDays(today(), 1),
        receivedQty: 5,
        qty: 5,
      },
    ];
    // The old delivery was fresh stock on its original day, not returned units.
    f.state.deliveries[0].date = yesterday;
    const sent = f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: f.lot, qty: 4, price: 2200 }],
    });
    expect(f.state.lots[0].returnedStock![0].qty).toBe(1);
    f.post({
      type: "deliveryCorrection",
      ...deliveryEditInput(f.state, sent)!,
      lines: [{ lotId: f.lot, qty: 2, price: 2200 }],
    });
    expect(f.state.lots[0].returnedStock![0].qty).toBe(3);
    expect(f.state.lots[0].ready).toBe(3);
    expect(f.state.lots[0].expiresOn).toBe(yesterday);
    expect(f.state.lots[0].returnedStock![0].expiresOn).toBe(
      addDays(today(), 1),
    );
  });
  it("blocks legacy returns whose original consumption cannot be established", () => {
    const f = fixture();
    delete f.state.deliveries[0].lines[0].stockTaken;
    f.state.lots[0].expiresOn = addDays(today(), -1);
    expect(deliveryEditability(f.state, f.delivery).reason).toContain(
      "Sumber retur",
    );
  });
});
