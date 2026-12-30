import type { State } from "./types";
import { number } from "@/lib/formatting";
import { lotStock } from "./product-stock";

export type ReadyStockIssue = { lotId: string; message: string };
export function readyStockIssues(
  state: State,
  lines: { lotId: string; qty: number }[],
  date: string,
): ReadyStockIssue[] {
  const totals = new Map<string, number>();
  for (const line of lines)
    totals.set(line.lotId, (totals.get(line.lotId) ?? 0) + line.qty);
  return [...totals].flatMap(([lotId, requested]) => {
    const lot = state.lots.find((item) => item.id === lotId);
    const product = state.products.find((item) => item.id === lot?.productId);
    const label = product?.name ?? "Produk",
      unit = product?.unit ?? "unit";
    let message = "";
    if (!lot)
      message =
        "Produk & lot tidak ditemukan. Pilih ulang produk yang tersedia.";
    else if (
      lines.some(
        (line) =>
          line.lotId === lotId &&
          (!Number.isSafeInteger(line.qty) || line.qty < 1),
      )
    )
      message = `${label}: isi jumlah dengan angka bulat minimal 1 pada setiap baris.`;
    else if (lotStock(lot, date).available === 0 && lot.ready > 0)
      message = `${label}: lot sudah melewati batas layak jual pada tanggal ini. Pilih lot lain.`;
    else if (requested > lotStock(lot, date).available)
      message = `${label}: total diminta ${number(requested)} ${unit}, stok siap ${number(lotStock(lot, date).available)} ${unit} (kurang ${number(requested - lotStock(lot, date).available)} ${unit}). Kurangi jumlah atau catat hasil produksi tambahan.`;
    return message ? [{ lotId, message }] : [];
  });
}
