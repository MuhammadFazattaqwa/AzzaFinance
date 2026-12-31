import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import {
  allocateProductStock,
  productReadyQty,
  combineProductLines,
} from "@/lib/domain/product-selection";
import { deliveryEditInput } from "@/features/distribution/correction";
function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (c: Record<string, unknown>) => {
    const r = execute(state, { date: today(), key: randomUUID(), ...c }, actor);
    state = r.state;
    return r.sourceId;
  };
  const date = addDays(today(), -1),
    product = post({
      type: "product",
      name: "Tahu Bakso",
      unit: "Biji",
      price: 2200,
    }),
    outlet = post({ type: "outlet", name: "Lapak uji", prices: {} }),
    account = post({
      type: "account",
      name: "DANA SETORAN",
      kind: "cash",
      opening: 0,
      protected: false,
    });
  const old = post({
      type: "openingStock",
      date,
      productId: product,
      qty: 20,
      value: 20000,
      estimated: false,
      expiresOn: date,
      reason: "Stok uji",
    }),
    delivery = post({
      type: "delivery",
      date,
      outletId: outlet,
      lines: [{ lotId: old, qty: 20, price: 2200 }],
    });
  post({
    type: "reconcile",
    returnPolicy: "next_day",
    deliveryId: delivery,
    salesDate: date,
    receiptDate: today(),
    receipt: 0,
    lines: [
      {
        lineId: state.deliveries[0].lines[0].id,
        sold: 16,
        returned: 4,
        damaged: 0,
        remaining: 0,
      },
    ],
  });
  const fresh = post({
    type: "openingStock",
    productId: product,
    qty: 10,
    value: 20000,
    estimated: false,
    expiresOn: addDays(today(), 2),
    reason: "Stok uji",
  });
  return {
    post,
    product,
    outlet,
    account,
    old,
    fresh,
    get state() {
      return state;
    },
  };
}
describe("One product selector with automatic physical stock allocation", () => {
  it("ships a combined amount from returns first and fresh production while keeping lot traceability", () => {
    const f = fixture(),
      key = randomUUID(),
      before = structuredClone(f.state),
      command = {
        type: "delivery",
        key,
        outletId: f.outlet,
        productLines: [
          { productId: f.product, qty: 8, price: 2200, expectedReady: 14 },
        ],
      };
    expect(productReadyQty(f.state, f.product, today())).toBe(14);
    const id = f.post(command),
      delivery = f.state.deliveries.find((d) => d.id === id)!;
    expect(delivery.lines.map((l) => [l.lotId, l.qty])).toEqual([
      [f.old, 4],
      [f.fresh, 4],
    ]);
    expect(f.state.lots.map((l) => l.ready)).toEqual([0, 6]);
    expect(f.state.lots[0].returnedStock![0].qty).toBe(0);
    expect(delivery.lines[0].stockTaken).toHaveLength(1);
    expect(delivery.lines[1].stockTaken).toEqual([]);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.sales).toEqual(before.sales);
    expect(f.post(command)).toBe(id);
    expect(f.state.lots[1].ready).toBe(6);
    f.post({
      type: "reconcile",
      deliveryId: id,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: delivery.lines.map((l) => ({
        lineId: l.id,
        sold: l.qty,
        returned: 0,
        damaged: 0,
        remaining: 0,
      })),
    });
    expect(
      f.state.sales
        .filter((s) => s.source === f.state.reconciliations.at(-1)!.id)
        .reduce((n, s) => n + s.cost, 0),
    ).toBe(12000);
  });
  it("preserves actual cash and historical unit costs on a direct sale split across stock sources", () => {
    const f = fixture(),
      id = f.post({
        type: "directSale",
        customer: "Pembeli uji",
        accountId: f.account,
        amountReceived: 11000,
        productLines: [{ productId: f.product, qty: 5, price: 2200 }],
      });
    expect(
      f.state.sales
        .filter((s) => s.source === id)
        .map((s) => [s.lotId, s.qty, s.cost]),
    ).toEqual([
      [f.old, 4, 4000],
      [f.fresh, 1, 2000],
    ]);
    expect(
      f.state.ledger
        .filter((e) => e.source === id)
        .reduce((n, e) => n + e.amount, 0),
    ).toBe(11000);
  });
  it("aggregates repeated product rows before checking availability and rejects shortages atomically", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outlet,
        productLines: [
          { productId: f.product, qty: 8, price: 2200 },
          { productId: f.product, qty: 8, price: 2500 },
        ],
      }),
    ).toThrow("stok siap 14");
    expect(f.state).toEqual(before);
  });
  it("edits a combined delivery using restored stock and keeps source movements auditable", () => {
    const f = fixture(),
      id = f.post({
        type: "delivery",
        outletId: f.outlet,
        productLines: [{ productId: f.product, qty: 8, price: 2200 }],
      }),
      input = deliveryEditInput(f.state, id)!;
    f.post({
      type: "deliveryCorrection",
      ...input,
      lines: [],
      productLines: [
        { productId: f.product, qty: 12, price: 2200, expectedReady: 14 },
      ],
    });
    expect(f.state.lots.map((l) => l.ready)).toEqual([0, 2]);
    expect(
      f.state.deliveries.find((d) => d.id === id)!.lines.map((l) => l.qty),
    ).toEqual([4, 8]);
    expect(
      f.state.operations
        .at(-1)
        ?.deliveryCorrection?.before.lines.map((l) => l.qty),
    ).toEqual([4, 4]);
  });
  it("rejects a stale total, empty selection and ambiguous mixed input without changing stock", () => {
    const f = fixture();
    f.post({
      type: "delivery",
      outletId: f.outlet,
      productLines: [{ productId: f.product, qty: 1, price: 2200 }],
    });
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outlet,
        productLines: [
          { productId: f.product, qty: 5, price: 2200, expectedReady: 14 },
        ],
      }),
    ).toThrow("Stok produk berubah");
    expect(() =>
      f.post({ type: "delivery", outletId: f.outlet, lines: [] }),
    ).toThrow("setidaknya satu");
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outlet,
        lines: [{ lotId: f.fresh, qty: 1, price: 2200 }],
        productLines: [{ productId: f.product, qty: 1, price: 2200 }],
      }),
    ).toThrow("jangan keduanya");
    expect(f.state).toEqual(before);
  });
  it("retains negotiated prices when grouping legacy drafts and never includes unavailable dates", () => {
    const f = fixture();
    expect(
      combineProductLines(f.state, [
        { lotId: f.old, qty: 4, price: 2200 },
        { lotId: f.fresh, qty: 2, price: 2200 },
        { lotId: f.fresh, qty: 1, price: 2500 },
      ]),
    ).toEqual([
      { productId: f.product, qty: 6, price: 2200 },
      { productId: f.product, qty: 1, price: 2500 },
    ]);
    expect(
      allocateProductStock(
        f.state,
        [{ productId: f.product, qty: 4, price: 2200 }],
        today(),
      ),
    ).toEqual([{ lotId: f.old, qty: 4, price: 2200 }]);
    expect(productReadyQty(f.state, f.product, addDays(today(), 3))).toBe(0);
    expect(productReadyQty(f.state, f.product, addDays(today(), -1))).toBe(0);
  });
});
