import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import {
  suggestPurchase,
  countMaterialUse,
} from "@/features/materials/replenishment";
import { openingHistoryMatches } from "@/features/materials/opening-correction";
import { report } from "@/features/reporting/service";
function fixture(qty = "140", value = 175000) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>) => {
    const result = execute(
      state,
      { key: randomUUID(), date: today(), ...command },
      actor,
    );
    state = result.state;
    return result;
  };
  const material = post({
    type: "material",
    name: "Bahan uji",
    unit: "unit",
    referencePrice: 1250,
  }).sourceId;
  post({
    type: "openingMaterial",
    date: addDays(today(), -1),
    materialId: material,
    qty,
    value,
    reason: "Stok awal nyata",
  });
  const account = post({
    type: "account",
    name: "Kas uji",
    kind: "cash",
    opening: 1000000,
    protected: false,
  }).sourceId;
  const product = post({
    type: "product",
    name: "Produk uji",
    unit: "biji",
    price: 2200,
  }).sourceId;
  const counts = (remainingQty: string) => {
    const m = state.materials[0];
    return [
      {
        materialId: material,
        remainingQty,
        expectedQty: m.qty,
        expectedValue: m.value,
        ...(m.lastCountSource
          ? { expectedCountSource: m.lastCountSource }
          : {}),
      },
    ];
  };
  return {
    get state() {
      return state;
    },
    post,
    material,
    account,
    product,
    counts,
  };
}
describe("Quantity-only production and counted replenishment", () => {
  it("records products ready for dispatch without material inputs, expenses or allocated costs", () => {
    const f = fixture(),
      before = structuredClone(f.state.materials);
    f.post({
      type: "production",
      quantityOnly: true,
      inputs: [],
      outputs: [{ productId: f.product, qty: 20, expiresOn: today() }],
      directCost: 0,
      estimated: false,
      note: "",
    });
    expect(f.state.materials).toEqual(before);
    expect(f.state.lots[0]).toMatchObject({
      qty: 20,
      ready: 20,
      uncosted: true,
      estimated: true,
    });
    expect(f.state.batches[0].inputs).toEqual([]);
    expect(f.state.batches[0].uncosted).toBe(true);
    expect(
      f.state.ledger.filter((entry) => entry.category === "production"),
    ).toEqual([]);
    expect(
      report(f.state, { from: addDays(today(), -1), to: today() }).hasUncosted,
    ).toBe(true);
  });
  it("suggests 120 when target is 140 and remaining is 20, with no negative buying", () => {
    expect(suggestPurchase("140", "20", 1250)).toEqual({
      qty: "120",
      amount: 150000,
    });
    expect(suggestPurchase("140", "160", 1250)).toEqual({
      qty: "0",
      amount: 0,
    });
    expect(suggestPurchase("1.5", "0.25", 18000)).toEqual({
      qty: "1.25",
      amount: 22500,
    });
  });
  it("counts remaining stock before adding purchases and pays only for the new purchase", () => {
    const f = fixture(),
      command = {
        type: "purchase",
        credit: false,
        dueDate: "",
        accountId: f.account,
        materialCounts: f.counts("20"),
        lines: [{ materialId: f.material, qty: "120", amount: 150000 }],
        key: randomUUID(),
      };
    const result = f.post(command);
    expect(f.state.materials[0]).toMatchObject({
      qty: "140",
      value: 175000,
      lastCountSource: result.sourceId,
    });
    expect(f.state.purchases[0].total).toBe(150000);
    expect(
      f.state.ledger.filter((entry) => entry.source === result.sourceId),
    ).toMatchObject([{ amount: -150000 }]);
    expect(
      f.state.movements.find(
        (move) => move.source === result.sourceId && move.to === "material_use",
      ),
    ).toMatchObject({ qty: "120", cost: 150000 });
    expect(openingHistoryMatches(f.state, f.material)).toBe(true);
    expect(f.post(command).duplicate).toBe(true);
    // Quantity/value returned to the same amounts; the count source still
    // prevents a stale modal from posting the same physical count again.
    expect(() => f.post({ ...command, key: randomUUID() })).toThrow("berubah");
  });
  it("saves remaining stock without creating a zero-valued purchase, debt or cash entry", () => {
    const f = fixture("200", 250000),
      before = structuredClone(f.state.ledger);
    f.post({
      type: "purchase",
      credit: true,
      dueDate: "",
      materialCounts: f.counts("160"),
      lines: [],
    });
    expect(f.state.materials[0]).toMatchObject({ qty: "160", value: 200000 });
    expect(f.state.purchases).toEqual([]);
    expect(f.state.debts).toEqual([]);
    expect(f.state.ledger).toEqual(before);
    expect(openingHistoryMatches(f.state, f.material)).toBe(true);
  });
  it("keeps Rupiah rounding residuals in remaining stock", () => {
    const f = fixture("3", 10000),
      first = countMaterialUse(f.state.materials[0], "1");
    expect(first).toMatchObject({
      usedQty: "2",
      usedCost: 6667,
      remainingValue: 3333,
    });
    f.post({
      type: "purchase",
      credit: false,
      dueDate: "",
      materialCounts: f.counts("1"),
      lines: [],
    });
    f.post({
      type: "purchase",
      credit: false,
      dueDate: "",
      materialCounts: f.counts("0"),
      lines: [],
    });
    expect(f.state.materials[0]).toMatchObject({ qty: "0", value: 0 });
    expect(
      f.state.movements
        .filter((move) => move.to === "material_use")
        .reduce((sum, move) => sum + move.cost, 0),
    ).toBe(10000);
  });
  it("rejects excess/duplicate counts and rolls back counts if cash is insufficient", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "purchase",
        credit: false,
        dueDate: "",
        materialCounts: f.counts("141"),
        lines: [],
      }),
    ).toThrow("melebihi");
    expect(() =>
      f.post({
        type: "purchase",
        credit: false,
        dueDate: "",
        materialCounts: [...f.counts("20"), ...f.counts("20")],
        lines: [],
      }),
    ).toThrow("ganda");
    expect(() =>
      f.post({
        type: "purchase",
        credit: false,
        dueDate: "",
        accountId: f.account,
        materialCounts: f.counts("20"),
        lines: [{ materialId: f.material, qty: "120", amount: 2000000 }],
      }),
    ).toThrow();
    expect(f.state).toEqual(before);
  });
  it("marks a later material-count period as having unallocated costs", () => {
    const f = fixture();
    f.post({
      type: "purchase",
      credit: false,
      dueDate: "",
      lines: [],
      materialCounts: f.counts("20"),
    });
    const summary = report(f.state, { from: today(), to: today() });
    expect(summary.materialUseCost).toBe(150000);
    expect(summary.hasUncosted).toBe(true);
    expect(summary.cashSurplus).toBe(0);
    expect(summary.revenue).toBe(0);
  });
  it("rejects a count dated before later stock movements", () => {
    const f = fixture();
    f.post({
      type: "purchase",
      credit: true,
      dueDate: "",
      lines: [{ materialId: f.material, qty: "1", amount: 1250 }],
    });
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "purchase",
        date: addDays(today(), -1),
        credit: false,
        dueDate: "",
        lines: [],
        materialCounts: f.counts("20"),
      }),
    ).toThrow("mendahului");
    expect(f.state).toEqual(before);
  });
  it("retains real sales/receipts and flags unknown product costs", () => {
    const f = fixture();
    f.post({
      type: "production",
      quantityOnly: true,
      date: addDays(today(), -1),
      inputs: [],
      outputs: [{ productId: f.product, qty: 20, expiresOn: today() }],
      directCost: 0,
      estimated: true,
      note: "",
    });
    const outlet = f.post({
      type: "outlet",
      name: "Lapak uji",
      contact: "",
      schedule: "",
      prices: {},
    }).sourceId;
    const delivery = f.post({
      type: "delivery",
      date: addDays(today(), -1),
      outletId: outlet,
      lines: [{ lotId: f.state.lots[0].id, qty: 20, price: 2200 }],
      note: "",
    }).sourceId;
    f.post({
      type: "reconcile",
      deliveryId: delivery,
      salesDate: addDays(today(), -1),
      receiptDate: today(),
      lines: [
        {
          lineId: f.state.deliveries[0].lines[0].id,
          sold: 10,
          returned: 2,
          damaged: 1,
          remaining: 7,
          saleable: true,
        },
      ],
      receipt: 10000,
      accountId: f.account,
      note: "",
    });
    const summary = report(f.state, {
      from: addDays(today(), -1),
      to: today(),
    });
    expect(summary.revenue).toBe(22000);
    expect(summary.hasUncosted).toBe(true);
    expect(summary.provisional).toBe(true);
    expect(f.state.sales[0].uncosted).toBe(true);
    expect(f.state.losses[0].uncosted).toBe(true);
    expect(f.state.receipts[0].amount).toBe(10000);
    expect(f.state.lots[0].ready).toBe(2);
  });
});
