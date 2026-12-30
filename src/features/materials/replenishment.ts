import type { Material, State } from "@/lib/domain/types";
import { exact, round } from "@/lib/domain/finance";
import { assert } from "@/lib/domain/errors";
export type PlanLine = Record<string, string | number | boolean>;
const validQty = (value: string) =>
  /^(0|[1-9]\d*)(\.\d{1,3})?$/.test(value) && exact(value).lte(100_000_000);

export function suggestPurchase(
  target: string,
  remaining: string,
  unitPrice: number,
) {
  assert(
    validQty(target) && validQty(remaining),
    "Isi jumlah kebutuhan dan sisa maksimal tiga desimal.",
  );
  const difference = exact(target).minus(remaining),
    qty = difference.lt(0) ? exact(0) : difference;
  return { qty: qty.toFixed(), amount: round(qty.mul(unitPrice)) };
}
export function countMaterialUse(material: Material, remaining: string) {
  assert(
    validQty(remaining),
    `Isi sisa ${material.name} dengan jumlah yang benar.`,
  );
  assert(
    exact(remaining).lte(material.qty),
    `Sisa ${material.name} melebihi stok tercatat. Periksa stok awal dan pembelian.`,
  );
  const used = exact(material.qty).minus(remaining);
  const cost = used.eq(0)
    ? 0
    : used.eq(material.qty)
      ? material.value
      : round(exact(material.value).mul(used).div(material.qty));
  return {
    materialId: material.id,
    beforeQty: material.qty,
    beforeValue: material.value,
    remainingQty: exact(remaining).toFixed(),
    remainingValue: material.value - cost,
    usedQty: used.toFixed(),
    usedCost: cost,
  };
}
export function updatePurchasePlan(
  state: State,
  line: PlanLine,
  key: string,
  value: string | number | boolean,
): PlanLine {
  const next = { ...line, [key]: value },
    material = state.materials.find((item) => item.id === next.materialId);
  if (key === "materialId" && material)
    Object.assign(next, {
      expectedQty: material.qty,
      expectedValue: material.value,
      remainingQty: exact(material.qty).eq(0) ? "0" : "",
      unitPrice: material.referencePrice ?? 0,
      expectedCountSource: material.lastCountSource ?? "",
    });
  if (key === "remainingQty" && material)
    Object.assign(next, {
      expectedQty: material.qty,
      expectedValue: material.value,
      expectedCountSource: material.lastCountSource ?? "",
    });
  try {
    if (
      ["remainingQty", "targetQty", "materialId"].includes(key) &&
      next.targetQty !== undefined
    )
      Object.assign(
        next,
        suggestPurchase(
          String(next.targetQty ?? ""),
          String(next.remainingQty ?? ""),
          Number(next.unitPrice ?? 0),
        ),
      );
    if (key === "qty" && validQty(String(value)))
      next.amount = round(
        exact(String(value)).mul(Number(next.unitPrice ?? 0)),
      );
  } catch {
    /* Incomplete input stays editable. */
  }
  return next;
}
export function preparePurchasePlan(
  state: State,
  lines: PlanLine[],
  targets: boolean,
): PlanLine[] {
  return lines.map((line) => {
    const material = state.materials.find(
      (item) => item.id === line.materialId,
    );
    return {
      remainingQty: material && exact(material.qty).eq(0) ? "0" : "",
      expectedQty: material?.qty ?? "0",
      expectedValue: material?.value ?? 0,
      expectedCountSource: material?.lastCountSource ?? "",
      unitPrice: material?.referencePrice ?? 0,
      ...(targets ? { targetQty: line.qty ?? "" } : {}),
      ...line,
    };
  });
}
export function buildCountedPurchase(state: State, plan: PlanLine[]) {
  const ids = new Set<string>();
  const materialCounts = plan.map((line) => {
    const material = state.materials.find(
      (item) => item.id === line.materialId,
    );
    assert(material, "Pilih bahan untuk setiap baris.");
    assert(
      !ids.has(material.id),
      `Bahan ${material.name} muncul dua kali. Gabungkan pada satu baris.`,
    );
    ids.add(material.id);
    countMaterialUse(material, String(line.remainingQty ?? ""));
    return {
      materialId: material.id,
      remainingQty: String(line.remainingQty),
      expectedQty: String(line.expectedQty ?? material.qty),
      expectedValue: Number(line.expectedValue ?? material.value),
      ...(line.expectedCountSource
        ? { expectedCountSource: String(line.expectedCountSource) }
        : {}),
    };
  });
  const lines = plan.flatMap((line) => {
    const qty = String(line.qty ?? "");
    assert(validQty(qty), "Isi jumlah Beli hari ini dengan angka yang benar.");
    return exact(qty).gt(0)
      ? [
          {
            materialId: String(line.materialId),
            qty,
            amount: Number(line.amount),
          },
        ]
      : [];
  });
  return { lines, materialCounts };
}
