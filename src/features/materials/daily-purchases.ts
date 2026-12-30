import { z } from "zod";
import type { State } from "@/lib/domain/types";
import { exact, round, sum } from "@/lib/domain/finance";
import { assert } from "@/lib/domain/errors";
import { today } from "@/lib/formatting";

export type DailyPurchaseLine = Record<string, string | number | boolean>;
const validQty = (value: string) =>
  /^(0|[1-9]\d*)(\.\d{1,3})?$/.test(value) && exact(value).lte(100_000_000);

export function materialPurchaseDate(value?: string) {
  return z.iso.date().safeParse(value).success ? value! : today();
}
export function dailyMaterialPurchases(state: State, date: string) {
  const purchases = state.purchases.filter(
    (purchase) => purchase.date === date,
  );
  const materials = state.materials.map((material) => {
    const lines = purchases.flatMap((purchase) =>
      purchase.lines.filter((line) => line.materialId === material.id),
    );
    return {
      material,
      qty: lines
        .reduce((total, line) => total.plus(line.qty), exact(0))
        .toFixed(),
      amount: sum(lines.map((line) => line.amount)),
    };
  });
  return {
    date,
    purchases,
    materials,
    total: sum(purchases.map((purchase) => purchase.total)),
  };
}
export function prepareDailyPurchaseLines(
  state: State,
  lines: DailyPurchaseLine[],
) {
  return lines.map((line) => ({
    materialId: String(line.materialId ?? ""),
    qty: String(line.qty ?? "0"),
    amount: Number(line.amount ?? 0),
    unitPrice: Number(
      line.unitPrice ??
        state.materials.find((item) => item.id === line.materialId)
          ?.referencePrice ??
        0,
    ),
    ...(line.templateName ? { templateName: String(line.templateName) } : {}),
  }));
}
export function updateDailyPurchaseLine(
  state: State,
  line: DailyPurchaseLine,
  key: string,
  value: string | number | boolean,
): DailyPurchaseLine {
  const next = { ...line, [key]: value };
  if (key === "materialId")
    next.unitPrice =
      state.materials.find((item) => item.id === value)?.referencePrice ?? 0;
  if (
    (key === "qty" || key === "materialId") &&
    validQty(String(next.qty ?? ""))
  )
    next.amount = round(
      exact(String(next.qty)).mul(Number(next.unitPrice ?? 0)),
    );
  return next;
}
export function buildDailyPurchase(state: State, rows: DailyPurchaseLine[]) {
  const selected = new Set<string>();
  const lines = rows.flatMap((row) => {
    const material = state.materials.find((item) => item.id === row.materialId);
    assert(material, "Pilih bahan untuk setiap baris.");
    assert(
      !selected.has(material.id),
      `Bahan ${material.name} muncul dua kali. Gabungkan dalam satu baris.`,
    );
    selected.add(material.id);
    const qty = String(row.qty ?? ""),
      amount = Number(row.amount);
    assert(validQty(qty), "Isi jumlah dibeli maksimal tiga desimal.");
    assert(
      Number.isSafeInteger(amount) &&
        amount >= 0 &&
        amount <= 1_000_000_000_000,
      "Isi total biaya pembelian dengan Rupiah bulat yang benar.",
    );
    if (exact(qty).eq(0)) {
      assert(
        amount === 0,
        "Jumlah dibeli masih 0. Isi jumlah yang dibeli atau kosongkan biayanya.",
      );
      return [];
    }
    assert(amount > 0, `Isi total biaya pembelian ${material.name}.`);
    return [{ materialId: material.id, qty, amount }];
  });
  assert(lines.length > 0, "Isi minimal satu bahan yang dibeli.");
  return { dailyOnly: true, lines };
}
