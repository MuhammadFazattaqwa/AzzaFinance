import { photoExample } from "./estimate";
import type { State } from "@/lib/domain/types";

export const OWNER_TEMPLATE_TITLE = "Template produksi Azza Snack";
export function ownerProductionTemplate() {
  return { ...photoExample(), title: OWNER_TEMPLATE_TITLE };
}

// Names were transcribed from the photo and corrected by the owner.
export const ownerOutletNames = [
  "SUWARNO",
  "PAK AS AD",
  "PAK SALIM",
  "MAMAT",
  "PAK FAIZIN",
  "MBAK TRI",
  "MAS ARIP",
  "MBAK NUR",
  "DIVA",
  "LUTFI",
  "PAK TRIS",
  "WAFA",
  "MBAK SAROH",
  "MAMA TITIK",
  "MBAK IDA",
  "MAS TOLE",
  "PAK AMIK",
  "ABA DEDEN",
  "PAK LUGIK",
  "MBAK SANAH",
  "SHELY",
];

export const normalizedCatalogName = (name: string) =>
  name
    .normalize("NFKC")
    .toLocaleLowerCase("id-ID")
    .replace(/[.\s]+/g, "");
export type CatalogTarget = {
  kind: "product" | "material" | "outlet" | "template";
  name: string;
  index: number;
  price?: number;
};
export function ownerCatalogTargets(): CatalogTarget[] {
  const template = ownerProductionTemplate();
  return [
    ...template.products.map((p, i) => ({
      kind: "product" as const,
      name: p.name,
      price: p.price,
      index: i + 1,
    })),
    ...template.materials.map((m, i) => ({
      kind: "material" as const,
      name: m.name,
      price: m.price,
      index: i + 101,
    })),
    ...ownerOutletNames.map((name, i) => ({
      kind: "outlet" as const,
      name,
      index: i + 201,
    })),
    { kind: "template", name: OWNER_TEMPLATE_TITLE, index: 301 },
  ];
}

export function catalogOperationKey(target: CatalogTarget) {
  return `ca7a1027-0000-4000-8000-${String(target.index).padStart(12, "0")}`;
}

export function catalogCommand(s: State, target: CatalogTarget, date: string) {
  const key = catalogOperationKey(target);
  if (s.operations.some((o) => o.key === key)) return null;
  const matches = (items: { id: string; name: string }[]) => {
    const found = items.filter(
      (item) =>
        normalizedCatalogName(item.name) === normalizedCatalogName(target.name),
    );
    if (found.length > 1)
      throw new Error(
        `Ada nama ganda untuk ${target.name}. Periksa master data terlebih dahulu.`,
      );
    return found[0];
  };
  if (target.kind === "product") {
    const existing = matches(s.products),
      product = s.products.find((p) => p.id === existing?.id);
    if (product && product.price === target.price && product.active)
      return null;
    return {
      type: "product",
      key,
      date,
      ...(product ? { id: product.id } : {}),
      name: target.name,
      unit: product?.unit ?? "unit",
      price: target.price!,
      active: true,
    };
  }
  if (target.kind === "material") {
    const existing = matches(s.materials),
      material = s.materials.find((m) => m.id === existing?.id);
    if (material?.referencePrice === target.price) return null;
    // The sheet does not identify kg/litre/pack conversions. A generic unit
    // preserves the quoted quantities without inventing a physical conversion.
    return {
      type: "material",
      key,
      date,
      ...(material ? { id: material.id } : {}),
      name: target.name,
      unit: material?.unit ?? "unit",
      referencePrice: target.price,
    };
  }
  if (target.kind === "outlet") {
    const existing = matches(s.outlets),
      outlet = s.outlets.find((o) => o.id === existing?.id);
    if (outlet?.name === target.name) return null;
    return {
      type: "outlet",
      key,
      date,
      ...(outlet ? { id: outlet.id } : {}),
      name: target.name,
      contact: outlet?.contact ?? "",
      schedule: outlet?.schedule ?? "",
      active: outlet?.active ?? true,
      prices: outlet?.prices ?? {},
    };
  }
  const templates = s.drafts.filter(
    (d) =>
      d.kind === "productionEstimate" &&
      d.status === "draft" &&
      d.payload.title === target.name,
  );
  if (templates.length) return null;
  return {
    type: "draft",
    key,
    date,
    kind: "productionEstimate",
    payload: ownerProductionTemplate(),
  };
}

export function assertCatalogOnly(before: State, after: State) {
  const editable = new Set<keyof State>([
    "products",
    "materials",
    "outlets",
    "drafts",
    "operations",
    "audit",
    "revision",
  ]);
  for (const collection of (Object.keys(before) as (keyof State)[]).filter(
    (key) => !editable.has(key),
  ))
    if (
      JSON.stringify(before[collection]) !== JSON.stringify(after[collection])
    )
      throw new Error(`Impor katalog tidak boleh mengubah ${collection}.`);
  for (const material of before.materials) {
    const saved = after.materials.find((m) => m.id === material.id);
    if (!saved || saved.qty !== material.qty || saved.value !== material.value)
      throw new Error(
        "Impor katalog tidak boleh mengubah persediaan bahan lama.",
      );
  }
  for (const material of after.materials.filter(
    (m) => !before.materials.some((old) => old.id === m.id),
  ))
    if (material.qty !== "0" || material.value !== 0)
      throw new Error("Bahan baru harus mulai tanpa stok atau nilai fiktif.");
}
