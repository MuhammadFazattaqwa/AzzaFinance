import type { State } from "./types";
import { lotStock } from "./product-stock";
import { assert } from "./errors";
import { number } from "@/lib/formatting";
export type ProductSelection = {
  productId: string;
  qty: number;
  price: number;
  expectedReady?: number;
};
export function readyProductLots(s: State, productId: string, date: string) {
  return s.lots.filter((l) => {
    if (l.productId !== productId) return false;
    const origin =
      s.batches.find((b) => b.id === l.batchId)?.date ??
      s.movements.find(
        (m) =>
          m.lotId === l.id && (m.from === "production" || m.from === "opening"),
      )?.date;
    return (!origin || origin <= date) && lotStock(l, date).available > 0;
  });
}
export function productReadyQty(s: State, productId: string, date: string) {
  return readyProductLots(s, productId, date).reduce(
    (n, l) => n + lotStock(l, date).available,
    0,
  );
}
export function productSelectionIssues(
  s: State,
  lines: { productId: string; qty: number }[],
  date: string,
) {
  const totals = new Map<string, number>();
  for (const l of lines)
    totals.set(l.productId, (totals.get(l.productId) ?? 0) + l.qty);
  return [...totals].flatMap(([id, qty]) => {
    const product = s.products.find((p) => p.id === id),
      available = productReadyQty(s, id, date);
    const message =
      !product || !product.active
        ? "Pilih produk yang masih aktif."
        : !Number.isSafeInteger(qty) ||
            lines.some(
              (l) =>
                l.productId === id &&
                (!Number.isSafeInteger(l.qty) || l.qty < 1),
            )
          ? `${product.name}: isi jumlah bulat minimal 1.`
          : qty > available
            ? `${product.name}: diminta ${number(qty)} ${product.unit}, stok siap ${number(available)} ${product.unit}. Kurangi jumlah atau catat produksi tambahan.`
            : "";
    return message ? [{ productId: id, message }] : [];
  });
}
export function allocateProductStock(
  s: State,
  lines: ProductSelection[],
  date: string,
) {
  assert(lines.length > 0, "Pilih setidaknya satu produk.");
  const issue = productSelectionIssues(s, lines, date)[0];
  assert(!issue, issue?.message ?? "Periksa stok produk.");
  for (const l of lines)
    assert(
      l.expectedReady === undefined ||
        l.expectedReady === productReadyQty(s, l.productId, date),
      "Stok produk berubah. Muat ulang dan periksa jumlah sebelum menyimpan.",
    );
  const used = new Map<string, number>(),
    result: { lotId: string; qty: number; price: number }[] = [];
  for (const line of lines) {
    let left = line.qty;
    const parts = readyProductLots(s, line.productId, date)
      .flatMap((l) => {
        const stock = lotStock(l, date),
          expiry = (l.returnedStock ?? [])
            .filter((r) => r.qty > 0 && r.date <= date && r.expiresOn >= date)
            .map((r) => r.expiresOn)
            .sort()[0];
        return [
          {
            lotId: l.id,
            kind: "return",
            qty: stock.returned,
            expiresOn: expiry ?? l.expiresOn,
          },
          {
            lotId: l.id,
            kind: "other",
            qty: stock.other,
            expiresOn: l.expiresOn,
          },
        ].filter((p) => p.qty > 0);
      })
      .sort(
        (a, b) =>
          Number(b.kind === "return") - Number(a.kind === "return") ||
          a.expiresOn.localeCompare(b.expiresOn) ||
          a.lotId.localeCompare(b.lotId),
      );
    for (const part of parts) {
      const key = `${part.lotId}/${part.kind}`,
        qty = Math.min(left, part.qty - (used.get(key) ?? 0));
      if (qty <= 0) continue;
      used.set(key, (used.get(key) ?? 0) + qty);
      left -= qty;
      const existing = result.find(
        (l) => l.lotId === part.lotId && l.price === line.price,
      );
      if (existing) existing.qty += qty;
      else result.push({ lotId: part.lotId, qty, price: line.price });
      if (!left) break;
    }
    assert(left === 0, "Pembagian stok produk tidak seimbang.");
  }
  return result;
}
export function combineProductLines(
  s: State,
  lines: { lotId?: string; productId?: string; qty: number; price: number }[],
) {
  const combined: ProductSelection[] = [];
  for (const line of lines) {
    const productId =
      line.productId ??
      s.lots.find((l) => l.id === line.lotId)?.productId ??
      "";
    const found = combined.find(
      (l) => l.productId === productId && l.price === line.price,
    );
    if (found) found.qty += Number(line.qty);
    else
      combined.push({
        productId,
        qty: Number(line.qty),
        price: Number(line.price),
      });
  }
  return combined;
}
