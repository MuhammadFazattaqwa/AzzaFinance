import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { readyStockIssues } from "@/lib/domain/ready-stock";

function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>) => {
    const result = execute(
      state,
      { date: today(), key: randomUUID(), ...command },
      actor,
    );
    state = result.state;
    return result.sourceId;
  };
  const productId = post({
    type: "product",
    name: "Tahu Cabai",
    unit: "Biji",
    price: 4500,
  });
  post({
    type: "openingStock",
    productId,
    qty: 10,
    value: 10000,
    expiresOn: today(),
    estimated: false,
    reason: "Stok nyata",
  });
  const outletId = post({
    type: "outlet",
    name: "Lapak uji",
    contact: "",
    schedule: "",
    prices: {},
  });
  const lotId = state.lots[0].id;
  return {
    get state() {
      return state;
    },
    post,
    productId,
    lotId,
    outletId,
  };
}

describe("Product unit labels and dispatch stock validation", () => {
  it("repairs the legacy numeric unit label without rewriting stock or sales", () => {
    const f = fixture();
    f.state.products[0].unit = "1"; // Existing malformed catalog data.
    f.post({
      type: "delivery",
      outletId: f.outletId,
      lines: [{ lotId: f.lotId, qty: 2, price: 4500 }],
      note: "",
    });
    const before = structuredClone(f.state),
      key = randomUUID();
    const command = {
      type: "product",
      key,
      id: f.productId,
      name: "Martabak",
      unit: "Biji",
      price: 2500,
      active: true,
    };
    const source = f.post(command);
    expect(f.state.products[0]).toMatchObject({
      name: "Martabak",
      unit: "Biji",
      price: 2500,
    });
    for (const collection of [
      "lots",
      "batches",
      "deliveries",
      "sales",
      "movements",
      "ledger",
    ] as const)
      expect(f.state[collection]).toEqual(before[collection]);
    expect(f.state.deliveries[0].lines[0].price).toBe(4500);
    expect(f.state.operations.at(-1)?.productUnitCorrection).toEqual({
      productId: f.productId,
      previousUnit: "1",
      unit: "Biji",
    });
    expect(f.state.audit.at(-1)?.reason).toContain("tidak dikonversi");
    expect(f.post(command)).toBe(source);
    expect(f.state.operations.filter((op) => op.key === key)).toHaveLength(1);
  });
  it("allows equivalent piece labels but rejects package conversion atomically", () => {
    const f = fixture();
    f.post({
      type: "product",
      id: f.productId,
      name: "Tahu Cabai",
      unit: "pcs",
      price: 5000,
      active: true,
    });
    f.post({
      type: "product",
      id: f.productId,
      name: "Tahu Cabai",
      unit: "BIJI",
      price: 5000,
      active: true,
    });
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "product",
        id: f.productId,
        name: "Tahu Cabai",
        unit: "Paket",
        price: 6000,
        active: true,
      }),
    ).toThrow("Satuan produk");
    expect(f.state).toEqual(before);
  });
  it("rejects new numeric unit names", () => {
    const f = fixture();
    expect(() =>
      f.post({ type: "product", name: "Martabak", unit: "1", price: 2500 }),
    ).toThrow("nama satuan");
  });
  it("identifies a 12-versus-10 shortage without mutating any record", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outletId,
        lines: [{ lotId: f.lotId, qty: 12, price: 4500 }],
      }),
    ).toThrow(
      "Tahu Cabai: total diminta 12 Biji, stok siap 10 Biji (kurang 2 Biji)",
    );
    expect(f.state).toEqual(before);
    f.post({
      type: "delivery",
      outletId: f.outletId,
      lines: [{ lotId: f.lotId, qty: 10, price: 4500 }],
    });
    expect(f.state.lots[0].ready).toBe(0);
    expect(f.state.deliveries).toHaveLength(1);
    expect(f.state.sales).toEqual([]);
  });
  it("adds repeated-lot rows before validating both deliveries and direct sales", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    const lines = [
      { lotId: f.lotId, qty: 6, price: 4500 },
      { lotId: f.lotId, qty: 5, price: 4500 },
    ];
    expect(() =>
      f.post({ type: "delivery", outletId: f.outletId, lines }),
    ).toThrow("total diminta 11");
    expect(() =>
      f.post({
        type: "directSale",
        customer: "Pembeli",
        amountReceived: 0,
        lines,
      }),
    ).toThrow("total diminta 11");
    expect(f.state).toEqual(before);
    lines[1].qty = 4;
    f.post({ type: "delivery", outletId: f.outletId, lines });
    expect(f.state.lots[0].ready).toBe(0);
    expect(f.state.deliveries[0].lines).toHaveLength(2);
  });
  it("explains expired, missing and invalid-quantity selections", () => {
    const f = fixture();
    expect(
      readyStockIssues(
        f.state,
        [{ lotId: f.lotId, qty: 1 }],
        addDays(today(), 1),
      )[0].message,
    ).toContain("batas layak jual");
    expect(
      readyStockIssues(f.state, [{ lotId: randomUUID(), qty: 1 }], today())[0]
        .message,
    ).toContain("Pilih ulang");
    expect(
      readyStockIssues(
        f.state,
        [
          { lotId: f.lotId, qty: 0 },
          { lotId: f.lotId, qty: 1 },
        ],
        today(),
      )[0].message,
    ).toContain("minimal 1");
  });
});
