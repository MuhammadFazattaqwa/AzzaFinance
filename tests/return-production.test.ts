import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { lotStock, productStock } from "@/lib/domain/product-stock";
import { productionTargets } from "@/features/production/targets";
import { prepareOrderFulfillment } from "@/features/orders/service";
import { readyStockIssues } from "@/lib/domain/ready-stock";
function fixture(sent = 20) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let s = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>) => {
    const r = execute(
      s,
      { date: today(), key: randomUUID(), ...command },
      actor,
    );
    s = r.state;
    return r;
  };
  const yesterday = addDays(today(), -1);
  const productId = post({
    type: "product",
    date: yesterday,
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  }).sourceId;
  const outletId = post({
    type: "outlet",
    date: yesterday,
    name: "Lapak uji",
    prices: {},
  }).sourceId;
  const lotId = post({
    type: "openingStock",
    date: yesterday,
    productId,
    qty: 20,
    value: 20000,
    estimated: false,
    expiresOn: yesterday,
    reason: "Stok uji",
  }).sourceId;
  const deliveryId = post({
    type: "delivery",
    date: yesterday,
    outletId,
    lines: [{ lotId, qty: sent, price: 2200 }],
  }).sourceId;
  const returned = (qty = 4, extra: Record<string, unknown> = {}) =>
    post({
      type: "reconcile",
      deliveryId,
      salesDate: yesterday,
      receiptDate: today(),
      receipt: 0,
      reuseReturns: true,
      lines: [
        {
          lineId: s.deliveries[0].lines[0].id,
          sold: sent - qty,
          returned: qty,
          damaged: 0,
          remaining: 0,
          saleable: true,
          returnedExpiresOn: addDays(today(), 2),
        },
      ],
      ...extra,
    });
  const produce = (qty = 300, extra: Record<string, unknown> = {}) =>
    post({
      type: "production",
      quantityOnly: true,
      targetStock: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs: [
        {
          productId,
          qty,
          cost: 0,
          expiresOn: today(),
          expectedReady: productStock(s, productId, today()).available,
        },
      ],
      ...extra,
    });
  return {
    get state() {
      return s;
    },
    actor,
    post,
    productId,
    outletId,
    lotId,
    deliveryId,
    returned,
    produce,
    yesterday,
  };
}
describe("Reusable returns and production stock targets", () => {
  it("new returns need only a quantity and automatically become available on the next sales day", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      key = randomUUID();
    const command = {
      type: "reconcile",
      returnPolicy: "next_day",
      deliveryId: f.deliveryId,
      date: f.yesterday,
      salesDate: f.yesterday,
      receiptDate: f.yesterday,
      receipt: 0,
      key,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 16,
          returned: 4,
          damaged: 0,
          remaining: 0,
        },
      ],
    };
    const source = f.post(command).sourceId;
    expect(f.state.lots[0].returnedStock?.[0]).toMatchObject({
      date: today(),
      expiresOn: today(),
      qty: 4,
      receivedQty: 4,
    });
    expect(productStock(f.state, f.productId, f.yesterday).available).toBe(0);
    expect(productStock(f.state, f.productId, today()).available).toBe(4);
    expect(f.state.reconciliations[0]).toMatchObject({
      returnPolicy: "next_day",
      lines: [{ saleable: true, returnedExpiresOn: today(), returned: 4 }],
    });
    expect(f.state.lots[0].expiresOn).toBe(f.yesterday);
    expect(f.state.sales[0]).toMatchObject({
      qty: 16,
      amount: 35200,
      cost: 16000,
    });
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.post(command).sourceId).toBe(source);
    expect(f.state.lots[0].ready).toBe(4);
    f.produce();
    expect(f.state.lots.at(-1)?.qty).toBe(296);
    expect(productStock(f.state, f.productId, today()).available).toBe(300);
  });
  it("yesterday's returns recorded this morning are usable immediately without a deadline or checkbox", () => {
    const f = fixture();
    f.returned(4, {
      returnPolicy: "next_day",
      reuseReturns: undefined,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 16,
          returned: 4,
          damaged: 0,
          remaining: 0,
        },
      ],
    });
    expect(f.state.lots[0].returnedStock?.[0]).toMatchObject({
      date: today(),
      expiresOn: today(),
      qty: 4,
    });
    f.post({
      type: "delivery",
      outletId: f.outletId,
      lines: [{ lotId: f.lotId, qty: 4, price: 2200 }],
    });
    expect(productStock(f.state, f.productId, today()).available).toBe(0);
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(0);
  });
  it("does not count damaged items as tomorrow's returns and never offers the same return twice", () => {
    const f = fixture();
    f.returned(2, {
      returnPolicy: "next_day",
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 16,
          returned: 2,
          damaged: 2,
          remaining: 0,
        },
      ],
    });
    expect(f.state.losses[0]).toMatchObject({ qty: 2, cost: 2000 });
    expect(productStock(f.state, f.productId, today()).returned).toBe(2);
    f.produce();
    expect(f.state.lots.at(-1)?.qty).toBe(298);
    f.post({
      type: "directSale",
      customer: "Pelanggan uji",
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 2, price: 2200 }],
    });
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(0);
    expect(productStock(f.state, f.productId, today()).available).toBe(298);
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outletId,
        lines: [{ lotId: f.lotId, qty: 1, price: 2200 }],
      }),
    ).toThrow(/stok|Stok/);
    expect(f.state).toEqual(before);
  });
  it("ignores obsolete manual return flags in a resumed draft and uses the automatic day", () => {
    const f = fixture();
    f.returned(4, {
      returnPolicy: "next_day",
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 16,
          returned: 4,
          damaged: 0,
          remaining: 0,
          saleable: false,
          returnedExpiresOn: addDays(today(), 10),
        },
      ],
    });
    expect(f.state.reconciliations[0].lines[0]).toMatchObject({
      saleable: true,
      returnedExpiresOn: today(),
    });
    expect(
      productStock(f.state, f.productId, addDays(today(), 1)).returned,
    ).toBe(0);
  });
  it("counts a returned item only once in ready stock even after it is dispatched and returned again", () => {
    const f = fixture();
    f.returned();
    const next = f.post({
      type: "delivery",
      outletId: f.outletId,
      lines: [{ lotId: f.lotId, qty: 4, price: 2200 }],
    }).sourceId;
    f.post({
      type: "reconcile",
      deliveryId: next,
      reuseReturns: true,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: f.state.deliveries.at(-1)!.lines[0].id,
          sold: 0,
          returned: 4,
          damaged: 0,
          remaining: 0,
          saleable: true,
          returnedExpiresOn: addDays(today(), 3),
        },
      ],
    });
    expect(f.state.lots[0].returnedStock?.map((r) => r.qty)).toEqual([0, 4]);
    expect(productStock(f.state, f.productId, today())).toEqual({
      returned: 4,
      other: 0,
      available: 4,
    });
    f.produce();
    expect(f.state.lots.at(-1)?.qty).toBe(296);
    expect(productStock(f.state, f.productId, today()).available).toBe(300);
  });
  it("accepts inspected next-day returns with a user-entered deadline and keeps the original production expiry", () => {
    const f = fixture(),
      original = f.state.lots[0].expiresOn;
    f.returned();
    expect(f.state.lots[0].expiresOn).toBe(original);
    expect(f.state.lots[0].returnedStock?.[0]).toMatchObject({
      date: today(),
      expiresOn: addDays(today(), 2),
      receivedQty: 4,
      qty: 4,
    });
    expect(productStock(f.state, f.productId, today())).toEqual({
      returned: 4,
      other: 0,
      available: 4,
    });
    expect(
      readyStockIssues(f.state, [{ lotId: f.lotId, qty: 4 }], today()),
    ).toEqual([]);
    expect(
      productStock(f.state, f.productId, addDays(today(), 3)).available,
    ).toBe(0);
  });
  it("rejects uninspected returns, missing/past deadlines and the legacy expired-return path atomically", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      lineId = f.state.deliveries[0].lines[0].id;
    const lines = [
      {
        lineId,
        sold: 16,
        returned: 4,
        damaged: 0,
        remaining: 0,
        saleable: true,
      },
    ];
    expect(() => f.returned(4, { lines })).toThrow("tanggal layak");
    expect(() =>
      f.returned(4, {
        lines: lines.map((l) => ({ ...l, returnedExpiresOn: f.yesterday })),
      }),
    ).toThrow("tanggal layak");
    expect(() =>
      f.returned(4, {
        lines: lines.map((l) => ({
          ...l,
          saleable: false,
          returnedExpiresOn: today(),
        })),
      }),
    ).toThrow("dinyatakan layak");
    expect(() => f.returned(4, { reuseReturns: false })).toThrow(
      "melewati masa layak",
    );
    expect(f.state).toEqual(before);
  });
  it("creates 296 new units for a target of 300 with four reusable returns, without double-counting on retries", () => {
    const f = fixture();
    f.returned();
    const before = structuredClone(f.state),
      key = randomUUID();
    const result = f.produce(300, { key });
    expect(f.state.lots.at(-1)).toMatchObject({
      qty: 296,
      ready: 296,
      uncosted: true,
    });
    expect(f.state.batches.at(-1)?.targets?.[0]).toMatchObject({
      targetQty: 300,
      returnedQty: 4,
      otherReadyQty: 0,
      stockBefore: 4,
      producedQty: 296,
    });
    expect(productStock(f.state, f.productId, today()).available).toBe(300);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.lots[0].ready).toBe(4);
    const after = structuredClone(f.state);
    const duplicate = f.post({
      type: "production",
      key,
      quantityOnly: true,
      targetStock: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs: [
        {
          productId: f.productId,
          qty: 300,
          cost: 0,
          expiresOn: today(),
          expectedReady: 4,
        },
      ],
    });
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.sourceId).toBe(result.sourceId);
    expect(f.state).toEqual(after);
    expect(() => f.produce()).toThrow("memenuhi target");
    expect(f.state).toEqual(after);
  });
  it("does not revive expired unused fresh stock in the same lot as eligible returns", () => {
    const f = fixture(10);
    f.returned();
    expect(f.state.lots[0].ready).toBe(14);
    expect(lotStock(f.state.lots[0], today())).toEqual({
      returned: 4,
      other: 0,
      available: 4,
    });
    f.produce();
    expect(f.state.lots.at(-1)?.qty).toBe(296);
    expect(productStock(f.state, f.productId, today()).available).toBe(300);
    expect(
      readyStockIssues(f.state, [{ lotId: f.lotId, qty: 5 }], today())[0]
        .message,
    ).toContain("stok siap 4");
  });
  it("tracks return depletion through redispatch and retains the original historical cost", () => {
    const f = fixture();
    f.returned();
    f.produce();
    const orderId = f.post({
      type: "order",
      kind: "outlet",
      outletId: f.outletId,
      customer: "",
      dueDate: today(),
      lines: [{ productId: f.productId, qty: 300, price: 2200 }],
    }).sourceId;
    const order = f.state.orders.find((o) => o.id === orderId)!,
      lines = prepareOrderFulfillment(f.state, order, today());
    expect(lines.reduce((n, l) => n + l.qty, 0)).toBe(300);
    f.post({
      type: "directSale",
      orderId,
      outletId: f.outletId,
      amountReceived: 0,
      lines,
    });
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(0);
    expect(productStock(f.state, f.productId, today()).available).toBe(0);
    expect(f.state.sales.reduce((n, sale) => n + sale.cost, 0)).toBe(20000);
  });
  it("counts other eligible ready stock in the total without deleting excess stock", () => {
    const f = fixture();
    f.returned();
    f.post({
      type: "openingStock",
      productId: f.productId,
      qty: 6,
      value: 0,
      estimated: true,
      expiresOn: today(),
      reason: "Stok siap lain",
    });
    f.produce();
    expect(f.state.lots.at(-1)?.qty).toBe(290);
    expect(f.state.batches.at(-1)?.targets?.[0]).toMatchObject({
      returnedQty: 4,
      otherReadyQty: 6,
      producedQty: 290,
    });
    expect(() => f.produce(100)).toThrow("melebihi target");
    expect(productStock(f.state, f.productId, today()).available).toBe(300);
  });
  it("calculates every variant separately and does not create zero-quantity lots", () => {
    const f = fixture();
    f.returned();
    const other = f.post({
      type: "product",
      name: "Tahu Cabai",
      unit: "Biji",
      price: 4500,
    }).sourceId;
    const outputs = [
      { productId: f.productId, qty: 4, expiresOn: today(), expectedReady: 4 },
      { productId: other, qty: 80, expiresOn: today(), expectedReady: 0 },
    ];
    const before = f.state.lots.length;
    f.post({
      type: "production",
      quantityOnly: true,
      targetStock: true,
      inputs: [],
      directCost: 0,
      estimated: true,
      outputs,
    });
    expect(f.state.lots.length).toBe(before + 1);
    expect(f.state.lots.at(-1)).toMatchObject({ productId: other, qty: 80 });
    expect(f.state.batches.at(-1)?.targets?.map((t) => t.producedQty)).toEqual([
      0, 80,
    ]);
  });
  it("rejects stale stock snapshots, duplicate products and stock targets attached to costed production", () => {
    const f = fixture();
    f.returned();
    const before = structuredClone(f.state);
    expect(() =>
      f.produce(300, {
        outputs: [
          {
            productId: f.productId,
            qty: 300,
            expiresOn: today(),
            expectedReady: 0,
          },
        ],
      }),
    ).toThrow("Stok siap berubah");
    const outputs = [
      {
        productId: f.productId,
        qty: 300,
        expiresOn: today(),
        expectedReady: 4,
      },
    ];
    expect(() => f.produce(300, { outputs: [...outputs, ...outputs] })).toThrow(
      "Satu produk",
    );
    expect(() => f.produce(300, { quantityOnly: false })).toThrow(
      "berdasarkan jumlah",
    );
    expect(f.state).toEqual(before);
  });
  it("uses the oldest eligible stock first and never consumes expired returned units", () => {
    const f = fixture();
    f.returned();
    f.post({
      type: "delivery",
      outletId: f.outletId,
      lines: [{ lotId: f.lotId, qty: 3, price: 2200 }],
    });
    expect(f.state.lots[0].returnedStock?.[0].qty).toBe(1);
    expect(productStock(f.state, f.productId, today()).available).toBe(1);
    expect(
      productStock(f.state, f.productId, addDays(today(), 3)).available,
    ).toBe(0);
    const preview = productionTargets(
      f.state,
      [{ productId: f.productId, qty: 300 }],
      today(),
    );
    expect(preview[0].producedQty).toBe(299);
  });
});
