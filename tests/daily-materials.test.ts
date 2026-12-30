import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { balance } from "@/lib/domain/finance";
import {
  dailyMaterialPurchases,
  prepareDailyPurchaseLines,
  buildDailyPurchase,
  updateDailyPurchaseLine,
  materialPurchaseDate,
} from "@/features/materials/daily-purchases";
import { report } from "@/features/reporting/service";
import { dailyPurchaseFromTemplate } from "@/features/materials/template-purchase";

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
    return result;
  };
  const materialId = post({
    type: "material",
    name: "Tahu Putih",
    unit: "pcs",
    referencePrice: 1000,
  }).sourceId;
  const accountId = post({
    type: "account",
    date: addDays(today(), -2),
    name: "Kas belanja",
    kind: "cash",
    protected: false,
    opening: 500000,
  }).sourceId;
  const buy = (
    date: string,
    qty: string,
    amount: number,
    extra: Record<string, unknown> = {},
  ) =>
    post({
      type: "purchase",
      dailyOnly: true,
      date,
      credit: false,
      dueDate: "",
      accountId,
      lines: [{ materialId, qty, amount }],
      ...extra,
    });
  return {
    get state() {
      return state;
    },
    post,
    buy,
    materialId,
    accountId,
  };
}
describe("Daily material purchase log", () => {
  it("keeps each day's purchases separate and shows zero on a date with no purchases", () => {
    const f = fixture(),
      yesterday = addDays(today(), -1);
    f.buy(yesterday, "140", 140000);
    expect(dailyMaterialPurchases(f.state, today()).materials[0]).toMatchObject(
      { qty: "0", amount: 0 },
    );
    f.buy(today(), "10", 10000);
    expect(dailyMaterialPurchases(f.state, today()).materials[0]).toMatchObject(
      { qty: "10", amount: 10000 },
    );
    expect(
      dailyMaterialPurchases(f.state, yesterday).materials[0],
    ).toMatchObject({ qty: "140", amount: 140000 });
    expect(dailyMaterialPurchases(f.state, addDays(today(), 1)).total).toBe(0);
    expect(f.state.materials[0]).toMatchObject({ qty: "0", value: 0 });
    expect(f.state.movements).toEqual([]);
    expect(balance(f.state, f.accountId)).toBe(350000);
  });
  it("adds multiple purchases within the same day, with exact three-decimal quantities", () => {
    const f = fixture();
    f.buy(today(), "0.1", 1000);
    f.buy(today(), "0.2", 2000);
    const day = dailyMaterialPurchases(f.state, today());
    expect(day.materials[0]).toMatchObject({ qty: "0.3", amount: 3000 });
    expect(day.total).toBe(3000);
    expect(day.purchases).toHaveLength(2);
  });
  it("preserves all old inventory, movements and financial history when posting a daily purchase", () => {
    const f = fixture();
    f.post({
      type: "openingMaterial",
      date: addDays(today(), -1),
      materialId: f.materialId,
      qty: "140",
      value: 140000,
      reason: "Catatan lama",
    });
    const before = structuredClone(f.state);
    f.buy(today(), "10", 10000);
    expect(f.state.materials).toEqual(before.materials);
    expect(f.state.movements).toEqual(before.movements);
    expect(f.state.operations.slice(0, before.operations.length)).toEqual(
      before.operations,
    );
    expect(f.state.purchases[0].dailyOnly).toBe(true);
    expect(dailyMaterialPurchases(f.state, today()).materials[0].qty).toBe(
      "10",
    );
  });
  it("records credit purchases without taking cash until the debt payment date", () => {
    const f = fixture(),
      source = f.buy(addDays(today(), -1), "140", 140000, {
        credit: true,
      }).sourceId;
    expect(balance(f.state, f.accountId)).toBe(500000);
    const debt = f.state.debts.find((item) => item.source === source)!;
    f.post({
      type: "debtPayment",
      debtId: debt.id,
      accountId: f.accountId,
      amount: 140000,
    });
    expect(f.state.materials[0].qty).toBe("0");
    expect(f.state.debtPayments[0].date).toBe(today());
    expect(balance(f.state, f.accountId)).toBe(360000);
    expect(dailyMaterialPurchases(f.state, today()).total).toBe(0);
    expect(dailyMaterialPurchases(f.state, addDays(today(), -1)).total).toBe(
      140000,
    );
  });
  it("posts retries only once and rolls back invalid or unaffordable purchases", () => {
    const f = fixture(),
      key = randomUUID();
    const first = f.buy(today(), "140", 140000, { key }),
      before = structuredClone(f.state);
    expect(f.buy(today(), "140", 140000, { key }).sourceId).toBe(
      first.sourceId,
    );
    expect(() => f.buy(today(), "1", 500000)).toThrow("Saldo bebas");
    expect(() =>
      f.buy(today(), "1", 1000, {
        materialCounts: [
          {
            materialId: f.materialId,
            remainingQty: "0",
            expectedQty: "0",
            expectedValue: 0,
          },
        ],
      }),
    ).toThrow("tanpa pemeriksaan");
    expect(() => f.buy(today(), "1", 1000, { lines: [] })).toThrow();
    expect(f.state).toEqual(before);
  });
  it("prepares new and saved draft rows without remainder fields or yesterday's balance", () => {
    const f = fixture();
    const rows = prepareDailyPurchaseLines(f.state, [
      {
        materialId: f.materialId,
        qty: "10",
        amount: 10000,
        remainingQty: "140",
        targetQty: "150",
        expectedQty: "140",
        expectedValue: 140000,
      },
    ]);
    expect(rows[0]).not.toHaveProperty("remainingQty");
    expect(rows[0]).not.toHaveProperty("targetQty");
    expect(prepareDailyPurchaseLines(f.state, [{}])[0]).toMatchObject({
      qty: "0",
      amount: 0,
    });
    expect(
      updateDailyPurchaseLine(f.state, rows[0], "qty", "20"),
    ).toMatchObject({ qty: "20", amount: 20000 });
    expect(buildDailyPurchase(f.state, rows)).toMatchObject({
      dailyOnly: true,
      lines: [{ materialId: f.materialId, qty: "10", amount: 10000 }],
    });
  });
  it("rejects empty, duplicate, fractional-cost and inconsistent zero-quantity inputs", () => {
    const f = fixture(),
      row = { materialId: f.materialId, qty: "1", amount: 1000 };
    expect(() => buildDailyPurchase(f.state, [row, row])).toThrow("dua kali");
    expect(() => buildDailyPurchase(f.state, [{ ...row, qty: "0" }])).toThrow(
      "masih 0",
    );
    expect(() =>
      buildDailyPurchase(f.state, [{ ...row, amount: 1.5 }]),
    ).toThrow("Rupiah bulat");
    expect(() =>
      buildDailyPurchase(f.state, [{ ...row, qty: "0", amount: 0 }]),
    ).toThrow("minimal satu");
    expect(buildDailyPurchase(f.state, [row]).lines).toHaveLength(1);
  });
  it("uses template quantities directly and marks aggregate spending without claiming product profit", () => {
    const f = fixture();
    const template = {
      title: "Belanja harian",
      products: [{ name: "Tahu Bakso", qty: 20, price: 2200 }],
      materials: [
        { name: "Tahu Putih", qty: "140", usedQty: "120", price: 1000 },
      ],
      additionalCost: 0,
      cycles: 30,
      assumeAllSold: true,
    };
    const initial = dailyPurchaseFromTemplate(f.state, template);
    expect(initial.lines[0]).toMatchObject({ qty: "140", amount: 140000 });
    expect(initial.lines[0]).not.toHaveProperty("remainingQty");
    f.post({
      type: "purchase",
      ...buildDailyPurchase(f.state, initial.lines),
      credit: false,
      dueDate: "",
      accountId: f.accountId,
    });
    const summary = report(f.state, { from: today(), to: today() });
    expect(summary.hasUncosted).toBe(true);
    expect(summary.hasDailyPurchases).toBe(true);
    expect(summary.dailyPurchaseCost).toBe(140000);
    expect(summary.cashSurplus).toBe(-140000);
  });
  it("validates calendar dates and respects locked periods and account protection", () => {
    const f = fixture();
    expect(materialPurchaseDate("2026-02-31")).toBe(today());
    expect(materialPurchaseDate("2026-12-31")).toBe("2026-12-31");
    f.state.periods.push({
      id: randomUUID(),
      date: today(),
      status: "locked",
      reason: "Selesai",
    });
    expect(() => f.buy(today(), "1", 1000)).toThrow("dikunci");
    f.state.periods.pop();
    f.state.accounts[0].protected = true;
    expect(() => f.buy(today(), "1", 1000)).toThrow("terlindungi");
    expect(f.state.purchases).toEqual([]);
  });
});
