import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import { exact } from "@/lib/domain/finance";
import {
  openingCorrectionInput,
  openingMaterialCorrection,
  openingRecoveryInput,
  openingHistoryMatches,
} from "@/features/materials/opening-correction";

function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>, as = actor) => {
    const result = execute(
      state,
      { key: randomUUID(), date: today(), ...command },
      as,
    );
    state = result.state;
    return result;
  };
  const material = post({
    type: "material",
    name: "Tahu Putih",
    unit: "unit",
  }).sourceId;
  const opening = post({
    type: "openingMaterial",
    materialId: material,
    qty: "10",
    value: 10000,
    reason: "Stok sebelum aplikasi",
    date: addDays(today(), -2),
  }).sourceId;
  const correction = (overrides: Record<string, unknown> = {}) => ({
    type: "openingMaterial",
    ...openingCorrectionInput(state, opening),
    reason: "Salah catat jumlah awal",
    qty: "12",
    value: 18000,
    ...overrides,
  });
  return {
    actor,
    material,
    opening,
    get state() {
      return state;
    },
    post,
    correction,
  };
}
describe("Auditable opening-material corrections", () => {
  it("recovers deleted opening history at the confirmed date without changing stock or cash", () => {
    const f = fixture(),
      original = structuredClone(
        f.state.operations.find((op) => op.id === f.opening),
      );
    f.state.movements = [];
    const date = addDays(today(), -1),
      input = openingRecoveryInput(f.state, f.material)!;
    const command = {
      type: "openingMaterial",
      ...input,
      date,
      key: randomUUID(),
      reason: "Pemulihan riwayat yang dihapus manual",
    };
    const recovery = f.post(command);
    expect(f.state.materials[0]).toMatchObject({ qty: "10", value: 10000 });
    expect(f.state.movements).toMatchObject([
      {
        source: recovery.sourceId,
        date,
        qty: "10",
        cost: 10000,
        from: "opening",
        to: "warehouse",
      },
    ]);
    expect(f.state.operations.find((op) => op.id === f.opening)).toEqual(
      original,
    );
    expect(f.state.operations.at(-1)?.openingRecovery).toBe(true);
    expect(f.state.operations.at(-1)?.openingSnapshot).toEqual({
      materialId: f.material,
      qty: "10",
      value: 10000,
    });
    expect(f.state.ledger).toEqual([]);
    expect(openingHistoryMatches(f.state, f.material)).toBe(true);
    expect(f.post(command).duplicate).toBe(true);
    expect(() => f.post({ ...command, key: randomUUID() })).toThrow(
      "Pemulihan hanya",
    );
  });
  it("rejects recovery that changes balances, is stale or is requested by an operator", () => {
    const f = fixture();
    f.state.movements = [];
    const command = {
      type: "openingMaterial",
      ...openingRecoveryInput(f.state, f.material),
      reason: "Riwayat dihapus",
    };
    expect(() => f.post({ ...command, qty: "11" })).toThrow(
      "tidak boleh mengubah",
    );
    expect(() => f.post({ ...command, expectedValue: 9000 })).toThrow(
      "Saldo berubah",
    );
    expect(() => f.post(command, { ...f.actor, role: "operator" })).toThrow(
      "pemilik",
    );
    expect(() => f.post({ ...command, correctSourceId: f.opening })).toThrow(
      "Pilih koreksi",
    );
    expect(f.state.movements).toEqual([]);
  });
  it("corrects only the opening date, retains the original and keeps subsequent date fixes linear", () => {
    const f = fixture(),
      original = structuredClone(f.state.movements[0]);
    const first = addDays(today(), -3),
      second = addDays(today(), -4);
    f.post(f.correction({ qty: "10", value: 10000, openingDate: first }));
    expect(f.state.movements[0]).toEqual(original);
    expect(f.state.movements[1]).toMatchObject({
      reversalOf: original.id,
      date: original.date,
      qty: "10",
      cost: 10000,
      from: "warehouse",
    });
    expect(f.state.movements[2]).toMatchObject({
      date: first,
      qty: "10",
      cost: 10000,
      to: "warehouse",
    });
    expect(openingMaterialCorrection(f.state, f.opening).effectiveDate).toBe(
      first,
    );
    f.post(f.correction({ qty: "10", value: 10000, openingDate: second }));
    expect(f.state.movements).toHaveLength(5);
    expect(openingMaterialCorrection(f.state, f.opening).effectiveDate).toBe(
      second,
    );
    expect(openingHistoryMatches(f.state, f.material)).toBe(true);
    expect(f.state.materials[0]).toMatchObject({ qty: "10", value: 10000 });
    expect(f.state.ledger).toEqual([]);
  });
  it("rejects future or locked target dates and refuses partial missing history", () => {
    const f = fixture(),
      target = addDays(today(), -3);
    expect(() =>
      f.post(f.correction({ openingDate: addDays(today(), 1) })),
    ).toThrow("masa depan");
    f.state.periods.push({
      id: randomUUID(),
      date: target,
      status: "locked",
      reason: "Ditutup",
    });
    expect(() => f.post(f.correction({ openingDate: target }))).toThrow(
      "dikunci",
    );
    f.state.periods = [];
    f.post(f.correction({ openingDate: undefined }));
    f.state.movements.shift();
    expect(openingRecoveryInput(f.state, f.material)).toBeNull();
    expect(() => f.post(f.correction())).toThrow();
  });
  it("preserves the original entry and balances stock quantity/value through correction movements", () => {
    const f = fixture(),
      original = structuredClone(f.state.movements[0]),
      operation = structuredClone(f.state.operations.at(-1));
    const result = f.post(f.correction());
    expect(f.state.materials[0]).toMatchObject({ qty: "12", value: 18000 });
    expect(f.state.movements[0]).toEqual(original);
    expect(f.state.operations.find((op) => op.id === f.opening)).toEqual(
      operation,
    );
    expect(f.state.movements.slice(-2)).toMatchObject([
      { from: "warehouse", to: "opening_correction", qty: "10", cost: 10000 },
      { from: "opening_correction", to: "warehouse", qty: "12", cost: 18000 },
    ]);
    const balance = f.state.movements.reduce(
      (sum, m) =>
        sum.add(m.to === "warehouse" ? m.qty : exact(m.qty).negated()),
      exact(0),
    );
    const value = f.state.movements.reduce(
      (sum, m) => sum + (m.to === "warehouse" ? m.cost : -m.cost),
      0,
    );
    expect(balance.toFixed()).toBe("12");
    expect(value).toBe(18000);
    expect(f.state.operations.at(-1)?.openingCorrection).toMatchObject({
      sourceId: f.opening,
      previousQty: "10",
      previousValue: 10000,
      qty: "12",
      value: 18000,
    });
    expect(
      f.state.audit.find((a) => a.source === result.sourceId)?.reason,
    ).toBe("Salah catat jumlah awal");
    expect(f.state.ledger).toEqual([]);
    expect(f.state.sales).toEqual([]);
  });
  it("supports value-only, quantity decreases, zeroing and a later replacement", () => {
    const f = fixture();
    for (const [qty, value] of [
      ["10", 12000],
      ["5", 6000],
      ["0", 0],
      ["2", 3000],
    ] as const) {
      f.post(f.correction({ qty, value }));
      expect(f.state.materials[0]).toMatchObject({ qty, value });
      expect(
        f.state.movements.every((m) => exact(m.qty).gt(0) && m.cost >= 0),
      ).toBe(true);
    }
    expect(f.state.ledger).toEqual([]);
  });
  it("does not double-post a retry and rejects stale balances or a no-op", () => {
    const f = fixture(),
      command = { ...f.correction(), key: randomUUID() };
    f.post(command);
    const before = structuredClone(f.state);
    expect(f.post(command).duplicate).toBe(true);
    expect(f.state).toEqual(before);
    expect(() => f.post({ ...command, key: randomUUID() })).toThrow(
      "Stok sudah berubah",
    );
    expect(() => f.post(f.correction())).toThrow("Tidak ada perubahan");
  });
  it("validates target material, source, reason, quantity and money", () => {
    const f = fixture();
    const invalid = [
      { materialId: randomUUID() },
      { correctSourceId: randomUUID() },
      { reason: "" },
      { qty: "-1" },
      { qty: "1.0001" },
      { qty: "0", value: 1 },
      { value: -1 },
      { value: 1.5 },
      { expectedQty: undefined },
    ];
    const before = structuredClone(f.state);
    for (const fields of invalid)
      expect(() => f.post(f.correction(fields))).toThrow();
    expect(f.state).toEqual(before);
  });
  it("enforces owner access and protects locked and chronological dates", () => {
    const f = fixture();
    expect(() =>
      f.post(f.correction(), { ...f.actor, role: "operator" }),
    ).toThrow("pemilik");
    expect(() =>
      execute(
        f.state,
        { ...f.correction(), key: randomUUID(), date: today() },
        { ...f.actor, businessId: randomUUID() },
      ),
    ).toThrow("usaha");
    expect(() => f.post(f.correction({ date: addDays(today(), 1) }))).toThrow(
      "masa depan",
    );
    expect(() => f.post(f.correction({ date: addDays(today(), -3) }))).toThrow(
      "Tanggal koreksi",
    );
    f.state.periods.push({
      id: randomUUID(),
      date: addDays(today(), -2),
      status: "locked",
      reason: "Periode ditutup",
    });
    expect(openingMaterialCorrection(f.state, f.opening).eligible).toBe(false);
    expect(() => f.post(f.correction())).toThrow();
  });
  it("locks opening corrections after a subsequent purchase", () => {
    const f = fixture();
    f.post({
      type: "purchase",
      supplier: "Pemasok uji",
      credit: true,
      dueDate: "",
      lines: [{ materialId: f.material, qty: "1", amount: 1000 }],
    });
    expect(openingCorrectionInput(f.state, f.opening)).toBeNull();
    expect(() =>
      f.post({
        type: "openingMaterial",
        correctSourceId: f.opening,
        materialId: f.material,
        qty: "12",
        value: 12000,
        reason: "Koreksi",
        expectedQty: "11",
        expectedValue: 11000,
      }),
    ).toThrow("sudah dibeli lagi");
  });
  it("uses the corrected carrying value for production then locks the opening", () => {
    const f = fixture();
    f.post(f.correction());
    const product = f.post({
      type: "product",
      name: "Tahu Bakso",
      unit: "biji",
      price: 2200,
    }).sourceId;
    f.post({
      type: "production",
      inputs: [{ materialId: f.material, qty: "2" }],
      outputs: [{ productId: product, qty: 2, cost: 3000, expiresOn: today() }],
      directCost: 0,
      estimated: false,
      note: "",
    });
    expect(f.state.materials[0]).toMatchObject({ qty: "10", value: 15000 });
    expect(f.state.batches[0].totalCost).toBe(3000);
    expect(openingMaterialCorrection(f.state, f.opening).eligible).toBe(false);
    expect(() =>
      f.post({
        type: "openingMaterial",
        correctSourceId: f.opening,
        materialId: f.material,
        qty: "12",
        value: 12000,
        reason: "Koreksi",
        expectedQty: "10",
        expectedValue: 15000,
      }),
    ).toThrow("dipakai produksi");
    expect(f.state.batches[0].totalCost).toBe(3000);
  });
  it("does not allow a second opening after cancelling the first", () => {
    const f = fixture();
    f.post(f.correction({ qty: "0", value: 0 }));
    expect(() =>
      f.post({
        type: "openingMaterial",
        materialId: f.material,
        qty: "10",
        value: 10000,
        reason: "Duplikat",
      }),
    ).toThrow("Saldo awal hanya");
  });
});
