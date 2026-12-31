import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { balance, outletDue } from "@/lib/domain/finance";
import {
  orderProgress,
  prepareOrderFulfillment,
  orderPaymentSummary,
} from "@/features/orders/service";
import {
  recurringAgenda,
  recurringBudget,
} from "@/features/recurring/schedule";
import { suggestedOutletDeduction } from "@/features/settlements/outlet-deduction";
function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (c: Record<string, unknown>, as = actor) => {
    const result = execute(
      state,
      { date: today(), key: randomUUID(), ...c },
      as,
    );
    state = result.state;
    return result.sourceId;
  };
  post({ type: "recurringImport", date: addDays(today(), -2) });
  const rule = (name: string) =>
    state.recurringRules.find((r) => r.code.endsWith(`-${name}`))!;
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    opening: 500000,
    kind: "cash",
    protected: false,
  });
  const productId = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  const lotId = post({
    type: "openingStock",
    productId,
    qty: 200,
    value: 0,
    estimated: true,
    expiresOn: addDays(today(), 7),
    reason: "Stok uji",
  });
  const outletId = rule("mama-titik").outletId;
  const order = (kind = "outlet", qty = 100, firm = false) => {
    const id = post({
      type: "order",
      kind,
      outletId,
      customer: kind === "direct" ? "Bu Sari" : "",
      dueDate: addDays(today(), 1),
      lines: [{ productId, qty, price: 2200 }],
      note: "",
    });
    // Historical orders from the earlier workflow remain readable and finishable.
    if (!firm) delete state.orders.find((o) => o.id === id)!.fulfillment;
    return id;
  };
  const ship = (
    orderId: string,
    qty: number,
    extra: Record<string, unknown> = {},
  ) =>
    post({
      type: "delivery",
      orderId,
      outletId,
      lines: [{ lotId, qty, price: 2200 }],
      ...extra,
    });
  const holiday = (ids: string[], from = today(), to = from) =>
    post({
      type: "holiday",
      from,
      to,
      reason: "Libur usaha",
      skippedRuleIds: ids,
    });
  return {
    get state() {
      return state;
    },
    post,
    actor,
    rule,
    accountId,
    productId,
    lotId,
    outletId,
    order,
    ship,
    holiday,
  };
}
describe("Additional orders", () => {
  it("preserves the meaning of pending order quantities before the first production lot exists", () => {
    const f = fixture(),
      productId = f.post({
        type: "product",
        name: "Produk baru",
        unit: "Biji",
        price: 2500,
      });
    f.post({
      type: "order",
      kind: "outlet",
      outletId: f.outletId,
      customer: "",
      dueDate: today(),
      lines: [{ productId, qty: 10, price: 2500 }],
    });
    expect(() =>
      f.post({
        type: "product",
        id: productId,
        name: "Produk baru",
        unit: "Paket",
        price: 2500,
      }),
    ).toThrow("jumlah stok atau pesanan");
    f.post({
      type: "product",
      id: productId,
      name: "Produk baru",
      unit: "pcs",
      price: 2500,
    });
    expect(f.state.orders[0].lines[0].qty).toBe(10);
  });
  it("records future dispatch plans without changing stock, cash or revenue, and keeps agreed prices", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      id = f.order();
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.lots).toEqual(before.lots);
    expect(f.state.sales).toEqual([]);
    f.post({
      type: "product",
      id: f.productId,
      name: "Tahu Bakso",
      unit: "Biji",
      price: 3000,
    });
    expect(f.state.orders[0].lines[0].price).toBe(2200);
    expect(
      prepareOrderFulfillment(f.state, f.state.orders[0], today()),
    ).toEqual([{ lotId: f.lotId, qty: 100, price: 2200 }]);
    const key = randomUUID(),
      command = {
        type: "delivery",
        key,
        orderId: id,
        outletId: f.outletId,
        lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
      };
    f.post(command);
    const posted = structuredClone(f.state);
    f.post(command);
    expect(f.state).toEqual(posted);
  });
  it("tracks partial deliveries through returns and rejects overfulfillment atomically", () => {
    const f = fixture(),
      id = f.order(),
      deliveryId = f.ship(id, 40),
      lineId = f.state.deliveries[0].lines[0].id;
    f.post({
      type: "reconcile",
      deliveryId,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId,
          sold: 30,
          returned: 10,
          damaged: 0,
          remaining: 0,
          saleable: true,
        },
      ],
    });
    expect(orderProgress(f.state, f.state.orders[0])).toMatchObject({
      fulfilled: 40,
      remaining: 60,
      status: "Sebagian",
    });
    const before = structuredClone(f.state);
    expect(() => f.ship(id, 61)).toThrow("sisa pesanan");
    expect(f.state).toEqual(before);
    f.ship(id, 60);
    expect(orderProgress(f.state, f.state.orders[0]).status).toBe("Selesai");
    expect(() => f.ship(id, 1)).toThrow("sisa pesanan");
  });
  it("fulfills direct customers as actual sales and receipts only when goods are handed over", () => {
    const f = fixture(),
      id = f.order("direct", 10);
    f.post({
      type: "directSale",
      orderId: id,
      customer: "Bu Sari",
      accountId: f.accountId,
      amountReceived: 8800,
      lines: [{ lotId: f.lotId, qty: 4, price: 2200 }],
    });
    expect(balance(f.state, f.accountId)).toBe(508800);
    expect(orderProgress(f.state, f.state.orders[0]).remaining).toBe(6);
    f.post({
      type: "directSale",
      orderId: id,
      customer: "Bu Sari",
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 6, price: 2200 }],
    });
    expect(f.state.sales.reduce((n, s) => n + s.amount, 0)).toBe(22000);
    const customer = f.state.outlets.find(
      (o) => o.name === "Pelanggan: Bu Sari",
    )!;
    expect(outletDue(f.state, customer.id)).toBe(13200);
    expect(balance(f.state, f.accountId)).toBe(508800);
    expect(orderProgress(f.state, f.state.orders[0]).status).toBe("Selesai");
  });
  it("locks fulfilled order details and cancels only the remainder without undoing delivered stock", () => {
    const f = fixture(),
      id = f.order();
    f.ship(id, 40);
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "order",
        id,
        kind: "outlet",
        outletId: f.outletId,
        customer: "",
        dueDate: today(),
        lines: [{ productId: f.productId, qty: 90, price: 2200 }],
      }),
    ).toThrow("sudah diserahkan");
    f.post({
      type: "orderCancel",
      orderId: id,
      reason: "Pemesan membatalkan sisanya",
    });
    expect(f.state.deliveries).toEqual(before.deliveries);
    expect(f.state.lots).toEqual(before.lots);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(orderProgress(f.state, f.state.orders[0])).toMatchObject({
      fulfilled: 40,
      remaining: 60,
      status: "Dibatalkan",
    });
    expect(() => f.ship(id, 1)).toThrow("dibatalkan");
  });
  it("checks destination, price and aggregate quantities across lots before moving any stock", () => {
    const f = fixture(),
      id = f.order(),
      before = structuredClone(f.state);
    expect(() => f.ship(id, 1, { outletId: randomUUID() })).toThrow("Tujuan");
    expect(() =>
      f.ship(id, 1, { lines: [{ lotId: f.lotId, qty: 1, price: 2100 }] }),
    ).toThrow("Harga");
    expect(() =>
      f.ship(id, 1, {
        lines: [
          { lotId: f.lotId, qty: 60, price: 2200 },
          { lotId: f.lotId, qty: 41, price: 2200 },
        ],
      }),
    ).toThrow("sisa pesanan");
    expect(f.state).toEqual(before);
  });
  it("allows edits before fulfillment but rejects duplicate, inactive or invalid order items", () => {
    const f = fixture(),
      id = f.order();
    const c = {
      type: "order",
      id,
      kind: "outlet",
      outletId: f.outletId,
      customer: "",
      dueDate: today(),
      lines: [{ productId: f.productId, qty: 50, price: 2500 }],
    };
    f.post(c);
    expect(f.state.orders[0].lines[0]).toMatchObject({ qty: 50, price: 2500 });
    expect(() => f.post({ ...c, lines: [...c.lines, ...c.lines] })).toThrow(
      "Gabungkan",
    );
    expect(() =>
      f.post({
        ...c,
        lines: [{ productId: randomUUID(), qty: 1, price: 1000 }],
      }),
    ).toThrow("masih aktif");
    expect(() =>
      f.post({
        ...c,
        lines: [
          { productId: f.productId, qty: 100000000, price: 1000000000000 },
        ],
      }),
    ).toThrow("terlalu besar");
  });
});
describe("Firm orders are complete sales on handover", () => {
  it("records confirmed payment of a completed order without reselling or deducting stock again", () => {
    const f = fixture(),
      id = f.order("outlet", 100, true);
    f.post({
      type: "directSale",
      orderId: id,
      outletId: f.outletId,
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
    });
    expect(orderPaymentSummary(f.state, f.state.orders[0])).toMatchObject({
      status: "Belum dibayar",
      total: 220000,
      cash: 0,
      outstanding: 220000,
    });
    const before = structuredClone(f.state),
      command = {
        type: "receipt",
        key: randomUUID(),
        orderId: id,
        outletId: f.outletId,
        accountId: f.accountId,
        amount: 220000,
        autoAllocate: true,
      };
    f.post(command);
    f.post(command);
    expect(balance(f.state, f.accountId)).toBe(720000);
    expect(orderPaymentSummary(f.state, f.state.orders[0])).toMatchObject({
      status: "Lunas",
      cash: 220000,
      outstanding: 0,
    });
    for (const k of [
      "lots",
      "sales",
      "deliveries",
      "batches",
      "reconciliations",
    ] as const)
      expect(f.state[k]).toEqual(before[k]);
    expect(f.state.receipts.at(-1)?.orderId).toBe(id);
    expect(f.state.ledger.at(-1)?.description).toContain("Pembayaran pesanan");
    const saved = structuredClone(f.state);
    expect(() => f.post({ ...command, key: randomUUID() })).toThrow(
      "melebihi sisa tagihan",
    );
    expect(f.state).toEqual(saved);
  });
  it("allocates handover cash to its own order before older consignment debt", () => {
    const f = fixture(),
      oldDelivery = f.post({
        type: "delivery",
        outletId: f.outletId,
        lines: [{ lotId: f.lotId, qty: 20, price: 2200 }],
      });
    f.post({
      type: "reconcile",
      deliveryId: oldDelivery,
      salesDate: today(),
      receiptDate: today(),
      receipt: 0,
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 20,
          returned: 0,
          damaged: 0,
          remaining: 0,
        },
      ],
    });
    const id = f.order("outlet", 100, true);
    f.post({
      type: "directSale",
      orderId: id,
      outletId: f.outletId,
      accountId: f.accountId,
      amountReceived: 220000,
      lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
    });
    expect(orderPaymentSummary(f.state, f.state.orders[0])).toMatchObject({
      status: "Lunas",
      cash: 220000,
      outstanding: 0,
    });
    expect(outletDue(f.state, f.outletId)).toBe(44000);
  });
  it("keeps targeted order receipts separate from earlier unpaid sales and rejects mismatched outlets", () => {
    const f = fixture(),
      first = f.order("outlet", 20, true);
    f.post({
      type: "directSale",
      orderId: first,
      outletId: f.outletId,
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 20, price: 2200 }],
    });
    const second = f.order("outlet", 100, true);
    f.post({
      type: "directSale",
      orderId: second,
      outletId: f.outletId,
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
    });
    const command = {
      type: "receipt",
      orderId: second,
      outletId: f.outletId,
      accountId: f.accountId,
      amount: 220000,
    };
    expect(() => f.post({ ...command, outletId: randomUUID() })).toThrow(
      "Tujuan pembayaran tidak sesuai",
    );
    f.post(command);
    expect(orderPaymentSummary(f.state, f.state.orders[1]).outstanding).toBe(0);
    expect(orderPaymentSummary(f.state, f.state.orders[0]).outstanding).toBe(
      44000,
    );
  });
  it("sells the complete outlet order immediately, with zero consignment stock and no invented cash", () => {
    const f = fixture(),
      id = f.order("outlet", 200, true);
    expect(f.state.lots[0].ready).toBe(200);
    expect(f.state.sales).toHaveLength(0);
    f.post({
      type: "directSale",
      orderId: id,
      outletId: f.outletId,
      amountReceived: 0,
      lines: [{ lotId: f.lotId, qty: 200, price: 2200 }],
    });
    expect(f.state.lots[0].ready).toBe(0);
    expect(f.state.deliveries).toHaveLength(0);
    expect(f.state.sales[0]).toMatchObject({
      orderId: id,
      outletId: f.outletId,
      qty: 200,
      amount: 440000,
    });
    expect(balance(f.state, f.accountId)).toBe(500000);
    expect(outletDue(f.state, f.outletId)).toBe(440000);
    expect(orderProgress(f.state, f.state.orders[0])).toMatchObject({
      remaining: 0,
      fulfilled: 200,
      status: "Selesai",
    });
  });
  it("decreases only the ordered stock and records actual partial payment once", () => {
    const f = fixture(),
      id = f.order("outlet", 100, true),
      key = randomUUID(),
      command = {
        type: "directSale",
        key,
        orderId: id,
        outletId: f.outletId,
        accountId: f.accountId,
        amountReceived: 110000,
        lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
      };
    f.post(command);
    expect(f.state.lots[0].ready).toBe(100);
    expect(outletDue(f.state, f.outletId)).toBe(110000);
    expect(balance(f.state, f.accountId)).toBe(610000);
    const after = structuredClone(f.state);
    f.post(command);
    expect(f.state).toEqual(after);
    expect(f.state.recurringPayments).toHaveLength(0);
  });
  it("rejects incomplete handover and the consignment path before changing stock or money", () => {
    const f = fixture(),
      id = f.order("outlet", 100, true),
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "directSale",
        orderId: id,
        outletId: f.outletId,
        amountReceived: 0,
        lines: [{ lotId: f.lotId, qty: 99, price: 2200 }],
      }),
    ).toThrow("seluruh jumlah pesanan");
    expect(() => f.ship(id, 100)).toThrow("Serahkan pesanan");
    expect(f.state).toEqual(before);
  });
  it("requires enough stock for all quantities and fully sells direct-customer orders too", () => {
    const f = fixture(),
      id = f.order("direct", 250, true),
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "directSale",
        orderId: id,
        customer: "Bu Sari",
        amountReceived: 0,
        lines: [{ lotId: f.lotId, qty: 250, price: 2200 }],
      }),
    ).toThrow("stok");
    expect(f.state).toEqual(before);
    const full = f.order("direct", 10, true);
    f.post({
      type: "directSale",
      orderId: full,
      customer: "Bu Sari",
      accountId: f.accountId,
      amountReceived: 22000,
      lines: [{ lotId: f.lotId, qty: 10, price: 2200 }],
    });
    expect(orderProgress(f.state, f.state.orders[1]).remaining).toBe(0);
    expect(balance(f.state, f.accountId)).toBe(522000);
  });
});
describe("Owner-selected holiday exceptions", () => {
  it("retains a previously selected holiday exception after its linked obligation is settled", () => {
    const f = fixture(),
      from = addDays(today(), 1),
      mama = f.rule("mama-titik"),
      id = f.holiday([mama.id], from);
    f.post({
      type: "recurringSettle",
      ruleId: mama.id,
      reason: "Pemilik mengonfirmasi lunas",
    });
    f.post({
      type: "holiday",
      id,
      from,
      to: from,
      reason: "Perbaiki alasan libur",
      skippedRuleIds: [mama.id],
    });
    expect(f.state.holidays[0].skippedRuleIds).toEqual([mama.id]);
  });
  it("waives only selected dates and obligations, without paying or forgiving debt", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    f.holiday([f.rule("emy").id, f.rule("belanja").id]);
    const agenda = recurringAgenda(f.state, today(), today());
    expect(agenda.find((a) => a.rule.id === f.rule("emy").id)).toMatchObject({
      amount: 0,
      attendance: "absent",
      remaining: 0,
    });
    expect(agenda.find((a) => a.rule.id === f.rule("belanja").id)?.amount).toBe(
      0,
    );
    expect(agenda.find((a) => a.rule.id === f.rule("arisan").id)?.amount).toBe(
      110000,
    );
    expect(agenda.find((a) => a.rule.code.endsWith("-motor"))?.amount).toBe(
      41000,
    );
    expect(f.state.debts).toEqual(before.debts);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.recurringRules).toEqual(before.recurringRules);
    expect(
      recurringAgenda(f.state, addDays(today(), 1), addDays(today(), 1)).find(
        (a) => a.rule.id === f.rule("belanja").id,
      )?.amount,
    ).toBe(50000);
  });
  it("supports planned multi-day holidays and keeps older unpaid obligations reserved", () => {
    const f = fixture(),
      from = addDays(today(), 1),
      to = addDays(today(), 3);
    f.holiday([f.rule("belanja").id], from, to);
    const budget = recurringBudget(f.state, today(), 5);
    expect(
      budget.agenda
        .filter(
          (a) =>
            a.rule.id === f.rule("belanja").id &&
            a.date >= from &&
            a.date <= to,
        )
        .every((a) => a.remaining === 0),
    ).toBe(true);
    expect(
      budget.agenda.find(
        (a) =>
          a.rule.id === f.rule("belanja").id && a.date === addDays(today(), -1),
      )?.remaining,
    ).toBe(50000);
  });
  it("cannot pay a waived day or record Emy as present until the holiday choice is changed", () => {
    const f = fixture();
    f.holiday([f.rule("emy").id, f.rule("mama-titik").id]);
    expect(() =>
      f.post({
        type: "attendance",
        ruleId: f.rule("emy").id,
        status: "present",
      }),
    ).toThrow("libur");
    expect(() =>
      f.post({
        type: "recurringPay",
        ruleId: f.rule("mama-titik").id,
        chargeDate: today(),
        amount: 50000,
      }),
    ).toThrow("libur");
    expect(
      suggestedOutletDeduction(f.state, f.outletId, today(), 223500),
    ).toBeNull();
  });
  it("rejects skipping already-paid charges and overlapping holidays, with complete rollback", () => {
    const f = fixture();
    f.post({
      type: "recurringPay",
      ruleId: f.rule("belanja").id,
      chargeDate: today(),
      accountId: f.accountId,
      amount: 50000,
    });
    const before = structuredClone(f.state);
    expect(() => f.holiday([f.rule("belanja").id])).toThrow("sudah dibayar");
    expect(f.state).toEqual(before);
    f.holiday([]);
    expect(() => f.holiday([])).toThrow("bertumpuk");
  });
  it("restores schedules on cancellation while preserving all cash, then respects locked periods", () => {
    const f = fixture(),
      id = f.holiday([f.rule("belanja").id]),
      before = structuredClone(f.state);
    f.post({ type: "holidayCancel", holidayId: id, reason: "Usaha jadi buka" });
    expect(
      recurringAgenda(f.state, today(), today()).find(
        (a) => a.rule.id === f.rule("belanja").id,
      )?.amount,
    ).toBe(50000);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.recurringPayments).toEqual(before.recurringPayments);
    f.post({ type: "period", status: "locked", reason: "Periode ditutup" });
    expect(() => f.holiday([])).toThrow("dikunci");
  });
  it("restricts holidays to owners and rejects missing migrations and oversized ranges", () => {
    const f = fixture(),
      operator = { ...f.actor, role: "operator" as const };
    expect(() =>
      f.post(
        {
          type: "holiday",
          from: today(),
          to: today(),
          reason: "Libur",
          skippedRuleIds: [],
        },
        operator,
      ),
    ).toThrow("pemilik");
    expect(() => f.holiday([], today(), addDays(today(), 366))).toThrow(
      "maksimal",
    );
    const legacy = structuredClone(f.state);
    delete (legacy as Partial<typeof legacy>).orders;
    expect(() =>
      execute(
        legacy,
        {
          type: "holiday",
          key: randomUUID(),
          date: today(),
          from: today(),
          to: today(),
          reason: "Libur",
          skippedRuleIds: [],
        },
        f.actor,
      ),
    ).toThrow("migrasi");
  });
});
