import type { State } from "@/lib/domain/types";
import { exact } from "@/lib/domain/finance";

export function openingHistoryMatches(state: State, materialId: string) {
  const material = state.materials.find((item) => item.id === materialId);
  if (!material) return false;
  const moves = state.movements.filter(
    (move) => move.itemType === "material" && move.itemId === materialId,
  );
  const qty = moves.reduce(
    (total, move) =>
      total.plus(
        move.to === "warehouse"
          ? move.qty
          : move.from === "warehouse"
            ? exact(move.qty).negated()
            : 0,
      ),
    exact(0),
  );
  const value = moves.reduce(
    (total, move) =>
      total.plus(
        move.to === "warehouse"
          ? move.cost
          : move.from === "warehouse"
            ? -move.cost
            : 0,
      ),
    exact(0),
  );
  return qty.eq(material.qty) && value.eq(material.value);
}

export function openingRecoveryInput(state: State, materialId: string) {
  const material = state.materials.find((item) => item.id === materialId);
  if (
    !material ||
    !exact(material.qty).gt(0) ||
    material.lastCountedAt !== undefined ||
    state.movements.some(
      (move) => move.itemType === "material" && move.itemId === materialId,
    ) ||
    state.purchases.some((purchase) =>
      purchase.lines.some((line) => line.materialId === materialId),
    ) ||
    state.batches.some((batch) =>
      batch.inputs.some((line) => line.materialId === materialId),
    )
  )
    return null;
  return {
    materialId,
    recoverMissingHistory: true,
    qty: material.qty,
    value: material.value,
    expectedQty: material.qty,
    expectedValue: material.value,
  };
}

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
    ) ||
    state.movements.some(
      (move) =>
        move.itemType === "material" &&
        move.itemId === material.id &&
        move.from === "warehouse" &&
        move.to === "material_use",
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
  else if (!openingHistoryMatches(state, material.id))
    reason =
      "Saldo dan riwayat bahan tidak cocok. Riwayat perlu diperiksa sebelum dikoreksi.";
  const effectiveDate =
    [...state.operations]
      .reverse()
      .find(
        (operation) =>
          operation.openingCorrection?.sourceId === sourceId &&
          operation.openingCorrection.openingDate,
      )?.openingCorrection?.openingDate ??
    opening?.date ??
    "";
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
  return {
    eligible: !reason,
    reason,
    opening,
    material,
    latestDate,
    effectiveDate,
  };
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
    openingDate: detail.effectiveDate,
  };
}
