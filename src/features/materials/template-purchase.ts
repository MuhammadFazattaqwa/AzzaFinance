import type { State } from "@/lib/domain/types";
import { calculateEstimate } from "@/features/production/estimate";
import { normalizedCatalogName } from "@/features/production/owner-catalog";

export function missingTemplateMaterials(state: State, input: unknown) {
  const estimate = calculateEstimate(input),
    seen = new Set<string>();
  return estimate.materials.flatMap((material) => {
    const name = normalizedCatalogName(material.name);
    if (
      seen.has(name) ||
      state.materials.some(
        (candidate) => normalizedCatalogName(candidate.name) === name,
      )
    )
      return [];
    seen.add(name);
    return [
      { name: material.name, unit: "unit", referencePrice: material.price },
    ];
  });
}

// A template only prepares editable form input. Posting still goes through the
// normal validated purchase command and atomic Supabase transaction.
export function purchaseFromTemplate(state: State, input: unknown) {
  const estimate = calculateEstimate(input),
    warnings: string[] = [];
  const lines = estimate.materials.map((material) => {
    const matches = state.materials.filter(
      (candidate) =>
        candidate.active &&
        normalizedCatalogName(candidate.name) ===
          normalizedCatalogName(material.name),
    );
    if (matches.length !== 1)
      warnings.push(
        `${material.name}: pilih bahan yang sesuai pada baris ini${matches.length > 1 ? " karena namanya ganda" : " karena nama belum cocok dengan master bahan"}.`,
      );
    if (material.purchase === 0)
      warnings.push(
        `${material.name}: isi total biaya pembelian aktual, atau hapus baris jika tidak dibeli.`,
      );
    if (material.purchase > 1_000_000_000_000)
      warnings.push(
        `${material.name}: total biaya melebihi batas per baris. Sesuaikan pembelian aktual.`,
      );
    return {
      materialId: matches.length === 1 ? matches[0].id : "",
      qty: material.qty,
      amount: material.purchase,
      templateName: material.name,
    };
  });
  return {
    lines,
    templateTitle: estimate.data.title,
    templateWarnings: warnings,
  };
}
