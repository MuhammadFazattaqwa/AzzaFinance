import type { Lot, State } from "./types";
import { assert } from "./errors";
import { sum } from "./finance";

export function lotStock(lot: Lot, date: string) {
  const returns = lot.returnedStock ?? [],
    returnedTotal = sum(returns.map((r) => r.qty));
  const returned = sum(
    returns
      .filter((r) => r.date <= date && r.expiresOn >= date)
      .map((r) => r.qty),
  );
  const other =
    lot.expiresOn >= date ? Math.max(0, lot.ready - returnedTotal) : 0;
  return { returned, other, available: returned + other };
}
export function productStock(s: State, productId: string, date: string) {
  const stocks = s.lots
    .filter((l) => l.productId === productId)
    .map((l) => lotStock(l, date));
  const returned = sum(stocks.map((s) => s.returned)),
    other = sum(stocks.map((s) => s.other));
  return { returned, other, available: returned + other };
}
export function takeReadyStock(lot: Lot, qty: number, date: string) {
  const taken: { returnedId: string; qty: number }[] = [];
  assert(
    qty <= lotStock(lot, date).available,
    "Stok layak jual tidak mencukupi pada tanggal ini.",
  );
  let left = qty;
  const candidates: {
    expiresOn: string;
    returned?: NonNullable<Lot["returnedStock"]>[number];
  }[] = (lot.returnedStock ?? [])
    .filter((r) => r.qty > 0 && r.date <= date && r.expiresOn >= date)
    .map((r) => ({ expiresOn: r.expiresOn, returned: r }));
  const other = lotStock(lot, date).other;
  if (other > 0) candidates.push({ expiresOn: lot.expiresOn });
  for (const part of candidates.toSorted(
    (a, b) =>
      Number(Boolean(b.returned)) - Number(Boolean(a.returned)) ||
      a.expiresOn.localeCompare(b.expiresOn),
  )) {
    const used = Math.min(left, part.returned ? part.returned.qty : other);
    if (part.returned) {
      part.returned.qty -= used;
      if (used > 0) taken.push({ returnedId: part.returned.id, qty: used });
    }
    left -= used;
    if (left === 0) break;
  }
  assert(left === 0, "Pembagian stok siap tidak seimbang.");
  lot.ready -= qty;
  return taken;
}
export function assertReturnStock(lots: Lot[]) {
  for (const lot of lots) {
    const records = lot.returnedStock ?? [];
    assert(
      records.every(
        (r) =>
          Number.isSafeInteger(r.qty) &&
          Number.isSafeInteger(r.receivedQty) &&
          r.receivedQty > 0 &&
          r.qty >= 0 &&
          r.qty <= r.receivedQty &&
          r.expiresOn >= r.date,
      ) && sum(records.map((r) => r.qty)) <= lot.ready,
      "Saldo retur tidak cocok dengan stok siap. Tidak ada perubahan disimpan.",
    );
  }
}
