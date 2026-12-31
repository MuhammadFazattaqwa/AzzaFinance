import type { CustomerOrder, State } from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";
import { sum, saleDue } from "@/lib/domain/finance";
import { lotStock } from "@/lib/domain/product-stock";

export function orderSales(s: State, order: CustomerOrder) {
  const deliveries = new Set(
    s.deliveries.filter((d) => d.orderId === order.id).map((d) => d.id),
  );
  const reconciliations = new Set(
    s.reconciliations
      .filter((r) => deliveries.has(r.deliveryId))
      .map((r) => r.id),
  );
  return s.sales.filter(
    (sale) => sale.orderId === order.id || reconciliations.has(sale.source),
  );
}
export function orderPaymentSummary(s: State, order: CustomerOrder) {
  const sales = orderSales(s, order);
  const ids = new Set(sales.map((sale) => sale.id));
  const total = sum(sales.map((sale) => sale.amount));
  const cash = sum(
    s.allocations.filter((a) => ids.has(a.saleId)).map((a) => a.amount),
  );
  const offsets = sum(
    s.offsetAllocations.filter((a) => ids.has(a.saleId)).map((a) => a.amount),
  );
  const outstanding = sum(sales.map((sale) => saleDue(s, sale.id)));
  const status =
    total === 0
      ? "Belum ditagihkan"
      : outstanding === 0
        ? "Lunas"
        : cash + offsets > 0
          ? "Dibayar sebagian"
          : "Belum dibayar";
  const tone =
    total === 0
      ? ("neutral" as const)
      : outstanding === 0
        ? ("success" as const)
        : ("warning" as const);
  return { total, cash, offsets, outstanding, status, tone };
}

export function orderProgress(s: State, order: CustomerOrder) {
  const lines = order.lines.map((line) => {
    const fulfilled =
      sum(
        s.deliveries
          .filter((d) => d.orderId === order.id)
          .flatMap((d) => d.lines)
          .filter(
            (l) =>
              s.lots.find((lot) => lot.id === l.lotId)?.productId ===
              line.productId,
          )
          .map((l) => l.qty),
      ) +
      sum(
        s.sales
          .filter(
            (sale) =>
              sale.orderId === order.id && sale.productId === line.productId,
          )
          .map((sale) => sale.qty),
      );
    return { ...line, fulfilled, remaining: Math.max(0, line.qty - fulfilled) };
  });
  const remaining = sum(lines.map((l) => l.remaining)),
    fulfilled = sum(lines.map((l) => l.fulfilled));
  return {
    lines,
    remaining,
    fulfilled,
    status:
      order.status === "cancelled"
        ? "Dibatalkan"
        : remaining === 0
          ? "Selesai"
          : fulfilled > 0
            ? "Sebagian"
            : "Menunggu",
  };
}
export function validateOrderFulfillment(
  s: State,
  orderId: string | undefined,
  kind: CustomerOrder["kind"],
  recipient: string,
  date: string,
  lines: { lotId: string; qty: number; price: number }[],
  flow: "delivery" | "sale",
) {
  if (!orderId) return;
  const order = s.orders?.find((o) => o.id === orderId);
  assert(
    order && order.status === "open",
    "Pesanan tidak ditemukan atau sudah dibatalkan.",
  );
  assert(
    order.kind === kind &&
      (kind === "outlet"
        ? order.outletId === recipient
        : order.customer === recipient),
    "Tujuan pengiriman tidak sesuai pesanan.",
  );
  assert(
    date >= order.date,
    "Tanggal penyerahan tidak boleh sebelum tanggal pesanan.",
  );
  assert(
    order.fulfillment !== "sale" || flow === "sale",
    "Pesanan pasti langsung dicatat terjual. Gunakan Serahkan pesanan, bukan pengiriman titip jual.",
  );
  const progress = orderProgress(s, order);
  const quantities = new Map<string, number>();
  for (const line of lines) {
    const lot = s.lots.find((l) => l.id === line.lotId),
      requested = progress.lines.find((l) => l.productId === lot?.productId);
    assert(lot && requested, "Produk yang dikirim tidak ada pada pesanan.");
    assert(
      line.price === requested.price,
      "Harga pengiriman harus sesuai harga yang disepakati dalam pesanan.",
    );
    quantities.set(
      lot.productId,
      (quantities.get(lot.productId) ?? 0) + line.qty,
    );
  }
  for (const [productId, qty] of quantities)
    assert(
      qty <= progress.lines.find((l) => l.productId === productId)!.remaining,
      "Jumlah pengiriman melebihi sisa pesanan. Muat ulang untuk melihat pengiriman terbaru.",
    );
  if (order.fulfillment === "sale")
    assert(
      progress.remaining > 0 &&
        progress.lines.every(
          (line) => (quantities.get(line.productId) ?? 0) === line.remaining,
        ),
      "Serahkan seluruh jumlah pesanan sekaligus. Lengkapi stok terlebih dahulu jika belum cukup.",
    );
}
export function orderStockReady(
  s: State,
  order: CustomerOrder,
  lines: { lotId: string; qty: number }[],
) {
  return orderProgress(s, order).lines.every(
    (line) =>
      line.remaining ===
      sum(
        lines
          .filter(
            (item) =>
              s.lots.find((l) => l.id === item.lotId)?.productId ===
              line.productId,
          )
          .map((item) => item.qty),
      ),
  );
}
export function prepareOrderFulfillment(
  s: State,
  order: CustomerOrder,
  date: string,
) {
  const used = new Map<string, number>();
  return orderProgress(s, order).lines.flatMap((line) => {
    let left = line.remaining;
    const result: { lotId: string; qty: number; price: number }[] = [];
    for (const lot of s.lots
      .filter(
        (l) =>
          l.productId === line.productId && lotStock(l, date).available > 0,
      )
      .toSorted((a, b) => a.expiresOn.localeCompare(b.expiresOn))) {
      const qty = Math.min(
        left,
        lotStock(lot, date).available - (used.get(lot.id) ?? 0),
      );
      if (qty <= 0) continue;
      result.push({ lotId: lot.id, qty, price: line.price });
      used.set(lot.id, (used.get(lot.id) ?? 0) + qty);
      left -= qty;
    }
    return result;
  });
}
