import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { balance, cashTotal, sum } from "@/lib/domain/finance";
import { today, addDays } from "@/lib/formatting";
import {
  dailyBook,
  dailyBookCsv,
} from "@/features/reporting/daily-book-service";
import {
  calculateEstimate,
  photoExample,
} from "@/features/production/estimate";
import { completeReport } from "@/features/settlements/complete-report";
const date = addDays(today(), -1),
  received = today();
function setup() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  function post(c: Record<string, unknown>) {
    const r = execute(state, { date, key: randomUUID(), ...c }, actor);
    state = r.state;
    return r;
  }
  const account = post({
    type: "account",
    name: "Kas uji",
    kind: "cash",
    protected: false,
    opening: 1000000,
  }).sourceId;
  const bakso = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "pcs",
    price: 2200,
  }).sourceId;
  const topping = post({
    type: "product",
    name: "Tahu Topping",
    unit: "paket",
    price: 11000,
  }).sourceId;
  const a = post({
      type: "outlet",
      name: "Toko A",
      contact: "",
      schedule: "",
      prices: {},
    }).sourceId,
    b = post({
      type: "outlet",
      name: "Toko B",
      contact: "",
      schedule: "",
      prices: {},
    }).sourceId;
  const l1 = post({
    type: "openingStock",
    productId: bakso,
    qty: 100,
    value: 100000,
    estimated: false,
    expiresOn: received,
    reason: "Stok pengujian",
  }).sourceId;
  const l2 = post({
    type: "openingStock",
    productId: topping,
    qty: 10,
    value: 50000,
    estimated: false,
    expiresOn: received,
    reason: "Stok pengujian",
  }).sourceId;
  const d1 = post({
    type: "delivery",
    outletId: a,
    note: "",
    lines: [
      { lotId: l1, qty: 50, price: 2200 },
      { lotId: l2, qty: 2, price: 11000 },
    ],
  }).sourceId;
  post({
    type: "delivery",
    outletId: a,
    note: "",
    lines: [{ lotId: l1, qty: 10, price: 2200 }],
  });
  post({
    type: "delivery",
    outletId: b,
    note: "",
    lines: [
      { lotId: l1, qty: 30, price: 2200 },
      { lotId: l2, qty: 3, price: 11000 },
    ],
  });
  const d = state.deliveries.find((d) => d.id === d1)!;
  post({
    type: "reconcile",
    date: received,
    deliveryId: d1,
    salesDate: date,
    receiptDate: received,
    note: "",
    lines: [
      { lineId: d.lines[0].id, ...completeReport(50, 1), saleable: true },
      { lineId: d.lines[1].id, ...completeReport(2, 1), saleable: true },
    ],
    receipt: 100000,
    accountId: account,
  });
  return {
    get state() {
      return state;
    },
    post,
    actor,
    account,
    bakso,
    topping,
    a,
    b,
  };
}
describe("Photo production estimate", () => {
  it("reproduces Rp1318000, Rp877500, Rp440500, and 30-cycle Rp13215000", () => {
    const r = calculateEstimate(photoExample());
    expect(r.potential).toBe(1318000);
    expect(r.purchases).toBe(877500);
    expect(r.consumed).toBe(877500);
    expect(r.surplus).toBe(440500);
    expect(r.projected).toBe(13215000);
  });
  it("retains unused purchasing value rather than charging several cycles at once", () => {
    const input = photoExample();
    input.materials = [
      { name: "Kemasan", qty: "5", price: 20000, usedQty: "1" },
    ];
    const r = calculateEstimate(input);
    expect(r.purchases).toBe(100000);
    expect(r.consumed).toBe(20000);
    expect(r.remaining).toBe(80000);
  });
  it("does not call potential sales a profit when sale assumptions are unknown", () => {
    const input = photoExample();
    input.assumeAllSold = false;
    const r = calculateEstimate(input);
    expect(r.potential).toBe(1318000);
    expect(r.surplus).toBeNull();
    expect(r.projected).toBeNull();
  });
  it("rejects excess usage, negative prices and amounts beyond safe integer Rupiah", () => {
    const input = photoExample();
    input.materials[0].usedQty = "151";
    expect(() => calculateEstimate(input)).toThrow("Pemakaian");
    input.materials[0].usedQty = "150";
    input.products[0].price = -1;
    expect(() => calculateEstimate(input)).toThrow();
    input.products[0] = { name: "Batas", qty: 100000000, price: 1000000000000 };
    expect(() => calculateEstimate(input)).toThrow("aman");
  });
  it("saves a server-calculated simulation with no effect on cash, inventory or actual revenue", () => {
    const f = setup(),
      before = structuredClone(f.state),
      key = randomUUID();
    const c = {
      type: "draft",
      key,
      date: received,
      kind: "productionEstimate",
      payload: { ...photoExample(), totals: { surplus: 999999 } },
    };
    const result = f.post(c);
    expect(result.state.drafts.at(-1)?.payload.totals).toMatchObject({
      surplus: 440500,
      potential: 1318000,
    });
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.lots).toEqual(before.lots);
    expect(f.state.sales).toEqual(before.sales);
    expect(cashTotal(f.state)).toBe(cashTotal(before));
    expect(f.post(c).duplicate).toBe(true);
  });
  it("cannot overwrite a financial draft with a different simulation type", () => {
    const f = setup(),
      id = f.post({
        type: "draft",
        kind: "cash",
        payload: { description: "Belum lengkap" },
      }).sourceId;
    expect(() =>
      f.post({
        type: "draft",
        id,
        kind: "productionEstimate",
        payload: photoExample(),
      }),
    ).toThrow("Draf tidak tersedia");
  });
});
describe("Shop book: sent minus returned goods, one receipt per outlet", () => {
  it("interprets 50−1 as 49 sold only after explicit completion; respects damage", () => {
    expect(completeReport(50, 1)).toMatchObject({
      sold: 49,
      returned: 1,
      remaining: 0,
    });
    expect(completeReport(50, 1, 2).sold).toBe(47);
    expect(() => completeReport(50, 51)).toThrow();
    expect(() => completeReport(50, -1)).toThrow();
    expect(() => completeReport(50, 1.5)).toThrow();
  });
  it("groups quantities by SKU and unit and never duplicates receipts across deliveries", () => {
    const f = setup(),
      book = dailyBook(f.state, { date, received, q: "" }),
      a = book.rows.find((r) => r.id === f.a)!;
    expect(book.received).toBe(100000);
    expect(book.revenue).toBe(118800);
    expect(a.receivable).toBe(18800);
    expect(a.deliveries).toHaveLength(2);
    expect(a.items.find((i) => i.productId === f.bakso)).toMatchObject({
      sent: 60,
      sold: 49,
      returned: 1,
      remaining: 10,
      unit: "pcs",
    });
    expect(a.items.find((i) => i.productId === f.topping)?.unit).toBe("paket");
    expect(book.rows.find((r) => r.id === f.b)?.revenue).toBe(0);
    expect(book.pending).toBe(2);
  });
  it("separates delivery date from actual receipt date", () => {
    const f = setup();
    const old = dailyBook(f.state, { date, received: date, q: "" });
    expect(old.received).toBe(0);
    expect(old.revenue).toBe(118800);
    expect(balance(f.state, f.account)).toBe(1100000);
  });
  it("shows cash-only outlets without turning their receipts into revenue", () => {
    const f = setup(),
      outlet = f.post({
        type: "outlet",
        name: "Toko C",
        contact: "",
        schedule: "",
        prices: {},
      }).sourceId;
    f.post({
      type: "receipt",
      date: received,
      outletId: outlet,
      accountId: f.account,
      amount: 50000,
      note: "Uang belum dialokasikan",
    });
    const book = dailyBook(f.state, { date, received, q: "" }),
      c = book.rows.find((r) => r.id === outlet)!;
    expect(c.items).toHaveLength(0);
    expect(c.revenue).toBe(0);
    expect(c.received).toBe(50000);
    expect(c.unallocated).toBe(50000);
    expect(book.received).toBe(150000);
    expect(book.revenue).toBe(118800);
  });
  it("exports matching outlet filters with numeric values and no cash Kembali column", () => {
    const f = setup(),
      book = dailyBook(f.state, { date, received, outlet: f.a, q: "toko a" }),
      csv = dailyBookCsv(book);
    expect(csv.rows).toHaveLength(1);
    expect(csv.rows[0][2]).toBe("Toko A");
    expect(csv.headers.some((h) => h.includes("kembali"))).toBe(false);
    const index = csv.headers.indexOf("setoran_diterima_rp");
    expect(sum(csv.rows.map((r) => Number(r[index])))).toBe(book.received);
    expect(csv.rows[0][index]).toBe(100000);
    expect(
      dailyBook(f.state, { date, received, q: "Tidak ada" }).rows,
    ).toHaveLength(0);
  });
});
