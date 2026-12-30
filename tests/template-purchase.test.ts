import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today } from "@/lib/formatting";
import {
  ownerCatalogTargets,
  catalogCommand,
  ownerProductionTemplate,
} from "@/features/production/owner-catalog";
import {
  purchaseFromTemplate,
  missingTemplateMaterials,
} from "@/features/materials/template-purchase";

function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  for (const target of ownerCatalogTargets()) {
    const command = catalogCommand(state, target, today());
    if (command) state = execute(state, command, actor).state;
  }
  const account = execute(
    state,
    {
      type: "account",
      date: today(),
      key: randomUUID(),
      name: "Kas pengujian",
      kind: "cash",
      opening: 1000000,
      protected: false,
    },
    actor,
  );
  state = account.state;
  return { state, actor, accountId: account.sourceId };
}
describe("Editable purchases prepared from production templates", () => {
  it("registers missing template materials atomically without creating stock or cash", () => {
    const actor: Actor = {
      id: randomUUID(),
      businessId: randomUUID(),
      role: "operator",
    };
    const state = emptyState(actor.businessId),
      template = ownerProductionTemplate();
    const items = missingTemplateMaterials(state, template);
    const command = {
      type: "templateMaterials",
      date: today(),
      key: randomUUID(),
      items,
    };
    expect(items).toHaveLength(9);
    const result = execute(state, command, actor);
    expect(result.state.materials).toHaveLength(9);
    expect(
      result.state.materials.every(
        (material) => material.qty === "0" && material.value === 0,
      ),
    ).toBe(true);
    expect(result.state.ledger).toEqual([]);
    expect(result.state.purchases).toEqual([]);
    expect(
      purchaseFromTemplate(result.state, template).lines.every(
        (line) => line.materialId !== "",
      ),
    ).toBe(true);
    expect(execute(result.state, command, actor).duplicate).toBe(true);
  });
  it("preserves matching material IDs, units, prices and stock on registration", () => {
    const f = fixture(),
      before = structuredClone(f.state.materials[0]);
    const next = execute(
      f.state,
      {
        type: "templateMaterials",
        date: today(),
        key: randomUUID(),
        items: [
          { name: "TAHU PUTIH", unit: "kg", referencePrice: 999 },
          { name: "Bahan baru", unit: "gram", referencePrice: 100 },
        ],
      },
      f.actor,
    ).state;
    expect(next.materials[0]).toEqual(before);
    expect(next.materials).toHaveLength(10);
    expect(next.materials.at(-1)).toMatchObject({
      name: "Bahan baru",
      unit: "gram",
      referencePrice: 100,
      qty: "0",
      value: 0,
    });
    expect(missingTemplateMaterials(next, ownerProductionTemplate())).toEqual(
      [],
    );
  });
  it("rejects duplicate setup names and invalid units without partial changes", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    for (const items of [
      [
        { name: "Baru", unit: "unit", referencePrice: 1 },
        { name: "BARU", unit: "kg", referencePrice: 1 },
      ],
      [
        { name: "Baru", unit: "unit", referencePrice: 1 },
        { name: "Lain", unit: "", referencePrice: 1 },
      ],
    ])
      expect(() =>
        execute(
          f.state,
          {
            type: "templateMaterials",
            date: today(),
            key: randomUUID(),
            items,
          },
          f.actor,
        ),
      ).toThrow();
    expect(f.state).toEqual(before);
    expect(() =>
      execute(
        f.state,
        {
          type: "templateMaterials",
          date: today(),
          key: randomUUID(),
          items: [{ name: "Baru", unit: "unit", referencePrice: 1 }],
        },
        { ...f.actor, businessId: randomUUID() },
      ),
    ).toThrow("usaha");
  });
  it("copies nine material purchases totalling Rp877.500 without posting anything", () => {
    const f = fixture(),
      before = structuredClone(f.state),
      initial = purchaseFromTemplate(f.state, ownerProductionTemplate());
    expect(initial.lines).toHaveLength(9);
    expect(initial.templateWarnings).toEqual([]);
    expect(initial.lines.reduce((total, line) => total + line.amount, 0)).toBe(
      877500,
    );
    expect(initial.lines[0]).toMatchObject({
      materialId: f.state.materials[0].id,
      qty: "150",
      amount: 187500,
    });
    expect(f.state).toEqual(before);
  });
  it("uses purchase quantity rather than consumed quantity, cycles or extra production costs", () => {
    const f = fixture(),
      template = ownerProductionTemplate();
    template.materials[0].usedQty = "30";
    template.cycles = 31;
    template.additionalCost = 50000;
    const initial = purchaseFromTemplate(f.state, template);
    expect(initial.lines[0]).toMatchObject({ qty: "150", amount: 187500 });
    expect(initial.lines.reduce((total, line) => total + line.amount, 0)).toBe(
      877500,
    );
  });
  it("leaves missing and ambiguous material IDs empty while preserving their quantity and cost", () => {
    const f = fixture(),
      template = ownerProductionTemplate();
    template.materials[0].name = "Bahan belum terdaftar";
    f.state.materials.push({
      ...f.state.materials[1],
      id: randomUUID(),
      name: "TAHU PONG",
    });
    const initial = purchaseFromTemplate(f.state, template);
    expect(initial.lines[0]).toMatchObject({
      materialId: "",
      qty: "150",
      amount: 187500,
    });
    expect(initial.lines[1].materialId).toBe("");
    expect(initial.templateWarnings).toHaveLength(2);
    expect(() =>
      execute(
        f.state,
        {
          type: "purchase",
          ...initial,
          date: today(),
          key: randomUUID(),
          supplier: "Pemasok",
          credit: false,
          dueDate: "",
          accountId: f.accountId,
        },
        f.actor,
      ),
    ).toThrow();
    expect(f.state.purchases).toEqual([]);
  });
  it("requires manual selection for inactive materials and uses exact Rupiah rounding", () => {
    const f = fixture(),
      template = ownerProductionTemplate();
    f.state.materials[0].active = false;
    template.materials[0] = {
      name: "Tahu Putih",
      qty: "1.125",
      usedQty: "0.125",
      price: 1250,
    };
    const initial = purchaseFromTemplate(f.state, template);
    expect(initial.lines[0]).toMatchObject({
      materialId: "",
      qty: "1.125",
      amount: 1406,
    });
    expect(initial.templateWarnings[0]).toContain("Tahu Putih");
  });
  it("keeps zero/oversized costs visible for correction and never bypasses posting validation", () => {
    const f = fixture(),
      template = ownerProductionTemplate();
    template.materials[0].price = 0;
    template.materials[1].qty = "2";
    template.materials[1].usedQty = "2";
    template.materials[1].price = 1_000_000_000_000;
    const initial = purchaseFromTemplate(f.state, template);
    expect(initial.lines[0].amount).toBe(0);
    expect(initial.lines[1].amount).toBe(2_000_000_000_000);
    expect(initial.templateWarnings).toHaveLength(2);
    expect(() =>
      execute(
        f.state,
        {
          type: "purchase",
          ...initial,
          date: today(),
          key: randomUUID(),
          supplier: "Pemasok",
          credit: false,
          dueDate: "",
          accountId: f.accountId,
        },
        f.actor,
      ),
    ).toThrow();
  });
  it("posts the reviewed purchase once through the normal command and preserves the template", () => {
    const f = fixture();
    f.state = execute(
      f.state,
      {
        type: "openingMaterial",
        date: today(),
        key: randomUUID(),
        materialId: f.state.materials[0].id,
        qty: "5",
        value: 6250,
        reason: "Sisa bahan sebelum pembelian harian",
      },
      f.actor,
    ).state;
    const initial = purchaseFromTemplate(f.state, ownerProductionTemplate());
    const draft = structuredClone(f.state.drafts),
      command = {
        type: "purchase",
        ...initial,
        date: today(),
        key: randomUUID(),
        supplier: "Pemasok uji",
        credit: false,
        dueDate: "",
        accountId: f.accountId,
      };
    const result = execute(f.state, command, f.actor),
      state = result.state;
    expect(state.purchases).toHaveLength(1);
    expect(state.purchases[0].total).toBe(877500);
    expect(state.materials[0]).toMatchObject({ qty: "155", value: 193750 });
    expect(
      state.ledger.filter((entry) => entry.source === result.sourceId),
    ).toMatchObject([{ amount: -877500, category: "purchase" }]);
    expect(state.batches).toEqual([]);
    expect(state.lots).toEqual([]);
    expect(state.drafts).toEqual(draft);
    expect(execute(state, command, f.actor).duplicate).toBe(true);
  });
});
