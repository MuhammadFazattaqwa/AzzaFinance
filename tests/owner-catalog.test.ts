import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today } from "@/lib/formatting";
import {
  calculateEstimate,
  initialSavedEstimate,
} from "@/features/production/estimate";
import {
  ownerCatalogTargets,
  ownerOutletNames,
  ownerProductionTemplate,
  catalogCommand,
  assertCatalogOnly,
} from "@/features/production/owner-catalog";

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
  const importCatalog = () => {
    for (const target of ownerCatalogTargets()) {
      const command = catalogCommand(state, target, today());
      if (!command) continue;
      const next = execute(state, command, actor).state;
      assertCatalogOnly(state, next);
      state = next;
    }
  };
  return {
    get state() {
      return state;
    },
    post,
    importCatalog,
  };
}
describe("Owner-confirmed persistent catalog", () => {
  it("imports all confirmed prices, names and quantities without financial postings", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    f.importCatalog();
    expect(f.state.products.map((p) => [p.name, p.price])).toEqual([
      ["Tahu Bakso", 2200],
      ["Tahu Topping", 11000],
      ["Tahu Cabai", 4500],
      ["Tahu Topping Biji", 1800],
    ]);
    expect(f.state.materials).toHaveLength(9);
    expect(f.state.materials.map((m) => m.referencePrice)).toEqual([
      1250, 10000, 100000, 20000, 20000, 340000, 10000, 20000, 20000,
    ]);
    expect(f.state.materials.every((m) => m.qty === "0" && m.value === 0)).toBe(
      true,
    );
    expect(f.state.outlets.map((o) => o.name)).toEqual(ownerOutletNames);
    const result = calculateEstimate(f.state.drafts[0].payload);
    expect(result).toMatchObject({
      potential: 1318000,
      cost: 877500,
      surplus: 440500,
      projected: 13215000,
    });
    expect(result.data).toEqual(ownerProductionTemplate());
    assertCatalogOnly(before, f.state);
  });
  it("reuses Mama Titik and keeps its payment link, contact and special prices", () => {
    const f = fixture();
    f.post({ type: "recurringImport" });
    const mama = f.state.outlets[0],
      rule = f.state.recurringRules.find((r) => r.outletId === mama.id)!;
    const product = f.post({
      type: "product",
      name: "Produk lama",
      unit: "pcs",
      price: 1500,
    });
    f.post({
      type: "outlet",
      ...mama,
      contact: "Kontak pemilik",
      schedule: "Pagi",
      prices: { [product]: 1200 },
    });
    f.importCatalog();
    expect(f.state.outlets).toHaveLength(21);
    expect(f.state.outlets.find((o) => o.id === mama.id)).toMatchObject({
      name: "MAMA TITIK",
      contact: "Kontak pemilik",
      schedule: "Pagi",
      prices: { [product]: 1200 },
    });
    expect(f.state.recurringRules.find((r) => r.id === rule.id)?.outletId).toBe(
      mama.id,
    );
  });
  it("resumes safely and preserves later owner changes on rerun", () => {
    const f = fixture();
    f.importCatalog();
    f.post({ type: "product", ...f.state.products[0], price: 2500 });
    f.post({
      type: "draft",
      kind: "productionEstimate",
      id: f.state.drafts[0].id,
      payload: { ...ownerProductionTemplate(), cycles: 24 },
    });
    const before = structuredClone(f.state);
    f.importCatalog();
    expect(f.state).toEqual(before);
  });
  it("retains existing inventory and its unit while adding a reference price", () => {
    const f = fixture();
    const id = f.post({ type: "material", name: "Tahu Putih", unit: "pcs" });
    f.post({
      type: "openingMaterial",
      materialId: id,
      qty: "10",
      value: 9000,
      reason: "Stok nyata sebelum impor",
    });
    f.importCatalog();
    expect(f.state.materials.find((m) => m.id === id)).toMatchObject({
      unit: "pcs",
      qty: "10",
      value: 9000,
      referencePrice: 1250,
    });
    f.post({
      type: "material",
      id,
      name: "Tahu Putih",
      unit: "pcs",
      referencePrice: 1300,
    });
    expect(f.state.materials.find((m) => m.id === id)?.value).toBe(9000);
    expect(() =>
      f.post({ type: "material", id, name: "Tahu Putih", unit: "kg" }),
    ).toThrow("Satuan bahan");
  });
  it("permits correcting a generic unit before inventory is used", () => {
    const f = fixture();
    f.importCatalog();
    const material = f.state.materials[0];
    f.post({
      type: "material",
      id: material.id,
      name: material.name,
      unit: "pcs",
      referencePrice: 1250,
    });
    expect(f.state.materials[0]).toMatchObject({
      unit: "pcs",
      qty: "0",
      value: 0,
    });
  });
  it("rejects ambiguous names and invalid reference prices", () => {
    const f = fixture();
    for (const name of ["MAMA TITIK", "Mama Titik"])
      f.post({ type: "outlet", name, contact: "", schedule: "", prices: {} });
    expect(() => f.importCatalog()).toThrow("nama ganda");
    for (const referencePrice of [-1, 1.5])
      expect(() =>
        f.post({
          type: "material",
          name: "Bahan",
          unit: "pcs",
          referencePrice,
        }),
      ).toThrow();
  });
  it("detects changes to cash, stock and linked obligations", () => {
    const f = fixture();
    f.importCatalog();
    const before = f.state,
      changed = structuredClone(before);
    changed.materials[0].qty = "1";
    expect(() => assertCatalogOnly(before, changed)).toThrow(
      "persediaan bahan",
    );
    changed.materials[0].qty = "0";
    changed.attendance.push({
      id: randomUUID(),
      ruleId: randomUUID(),
      date: today(),
      status: "absent",
      note: "Uji pengaman",
    });
    expect(() => assertCatalogOnly(before, changed)).toThrow("attendance");
  });
  it("opens the most recent valid persisted template and skips malformed drafts", () => {
    const data = { ...ownerProductionTemplate(), cycles: 18 };
    const saved = [
      { id: "old", payload: ownerProductionTemplate() },
      { id: "latest", payload: data },
      { id: "invalid", payload: {} },
    ];
    expect(initialSavedEstimate(saved)).toEqual({ id: "latest", data });
    expect(initialSavedEstimate([]).id).toBeUndefined();
  });
});
