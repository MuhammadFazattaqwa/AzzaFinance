import type { State } from "@/lib/domain/types";

export function openingMaterialCorrection(state: State, sourceId: string) {
  const opening = state.operations.find(
    (operation) =>
      operation.id === sourceId &&
      operation.type === "openingMaterial" &&
      !operation.openingCorrection,
  );
  const movement = state.movements.find(
    (item) =>
      item.source === sourceId &&
      item.itemType === "material" &&
      item.from === "opening" &&
      item.to === "warehouse",
  );
  const material = state.materials.find((item) => item.id === movement?.itemId);
  let reason = "";
  if (!opening || !material)
    reason = "Catatan stok awal bahan tidak ditemukan.";
  else if (
    state.purchases.some((purchase) =>
      purchase.lines.some((line) => line.materialId === material.id),
    ) ||
    state.batches.some((batch) =>
      batch.inputs.some((line) => line.materialId === material.id),
    )
  )
    reason =
      "Bahan sudah dibeli lagi atau dipakai produksi. Koreksi stok awal dikunci agar biaya transaksi berikutnya tetap utuh.";
  else if (
    state.periods.some(
      (period) => period.date === opening.date && period.status === "locked",
    )
  )
    reason =
      "Periode stok awal sudah dikunci. Pemilik perlu meninjau penguncian periode terlebih dahulu.";
  const latestDate =
    [
      opening?.date ?? "",
      ...state.operations
        .filter(
          (operation) =>
            operation.openingCorrection?.materialId === material?.id,
        )
        .map((operation) => operation.date),
    ]
      .sort()
      .at(-1) ?? "";
  return { eligible: !reason, reason, opening, material, latestDate };
}

export function openingCorrectionInput(state: State, sourceId: string) {
  const detail = openingMaterialCorrection(state, sourceId);
  if (!detail.eligible || !detail.material) return null;
  return {
    correctSourceId: sourceId,
    materialId: detail.material.id,
    expectedQty: detail.material.qty,
    expectedValue: detail.material.value,
    qty: detail.material.qty,
    value: detail.material.value,
  };
}
