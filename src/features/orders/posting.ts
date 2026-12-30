import type { State } from "@/lib/domain/types";
import type { Command } from "@/lib/domain/validation";
import { assert } from "@/lib/domain/errors";
import { orderProgress } from "./service";
import { exact, round, sum } from "@/lib/domain/finance";
export function postOrder(
  s: State,
  c: Extract<Command, { type: "order" }>,
  source: string,
) {
  const old = c.id ? s.orders.find((o) => o.id === c.id) : undefined;
  assert(!c.id || old, "Pesanan tidak ditemukan.");
  assert(
    !old || (old.status === "open" && orderProgress(s, old).fulfilled === 0),
    "Pesanan yang sudah diserahkan tidak dapat diubah. Batalkan sisanya lalu catat pesanan baru.",
  );
  assert(
    c.dueDate >= c.date,
    "Rencana kirim tidak boleh sebelum tanggal pesanan.",
  );
  assert(
    c.kind === "outlet"
      ? s.outlets.some((o) => o.id === c.outletId && o.active)
      : c.customer.trim().length > 0,
    "Pilih lapak aktif atau isi nama pelanggan.",
  );
  assert(
    c.kind !== "direct" || s.directSales,
    "Penjualan langsung belum diaktifkan.",
  );
  assert(
    new Set(c.lines.map((l) => l.productId)).size === c.lines.length,
    "Gabungkan produk yang sama dalam satu baris pesanan.",
  );
  assert(
    c.lines.every((l) =>
      s.products.some((p) => p.id === l.productId && p.active),
    ),
    "Pilih produk yang masih aktif.",
  );
  assert(
    sum(c.lines.map((l) => round(exact(l.qty).mul(l.price)))) <=
      1_000_000_000_000,
    "Total nilai pesanan terlalu besar.",
  );
  const data = {
    fulfillment: "sale" as const,
    date: c.date,
    dueDate: c.dueDate,
    kind: c.kind,
    outletId: c.kind === "outlet" ? c.outletId : "",
    customer: c.kind === "direct" ? c.customer.trim() : "",
    lines: c.lines,
    note: c.note,
  };
  if (old) Object.assign(old, data);
  else s.orders.push({ id: source, ...data, status: "open" });
}
export function cancelOrder(
  s: State,
  c: Extract<Command, { type: "orderCancel" }>,
) {
  const order = s.orders.find((o) => o.id === c.orderId);
  assert(
    order && order.status === "open" && orderProgress(s, order).remaining > 0,
    "Pesanan sudah selesai atau dibatalkan.",
  );
  assert(
    c.date >= order.date,
    "Pembatalan tidak boleh sebelum tanggal pesanan.",
  );
  Object.assign(order, {
    status: "cancelled",
    cancelledOn: c.date,
    cancelReason: c.reason,
  });
}
