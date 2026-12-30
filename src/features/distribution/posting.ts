import { randomUUID } from "node:crypto";
import type { State } from "@/lib/domain/types";
import type { Command } from "@/lib/domain/validation";
import { assert } from "@/lib/domain/errors";
import { readyStockIssues } from "@/lib/domain/ready-stock";
import { takeReadyStock } from "@/lib/domain/product-stock";
import { validateOrderFulfillment } from "@/features/orders/service";
import {
  deliveryEditability,
  deliveryStamp,
  stockForDeliveryEdit,
} from "./correction";
export function correctDelivery(
  s: State,
  c: Extract<Command, { type: "deliveryCorrection" }>,
) {
  const detail = deliveryEditability(s, c.deliveryId);
  assert(detail.eligible && detail.delivery, detail.reason);
  const old = detail.delivery;
  assert(
    deliveryStamp(old) === c.expectedStamp,
    "Pengiriman berubah. Muat ulang sebelum menyimpan koreksi.",
  );
  assert(
    c.date >= old.date,
    "Tanggal koreksi tidak boleh sebelum tanggal pengiriman.",
  );
  assert(
    JSON.stringify(old.lines.map((l) => [l.lotId, l.qty, l.price])) !==
      JSON.stringify(c.lines.map((l) => [l.lotId, l.qty, l.price])) ||
      old.note !== c.note,
    "Isian belum berubah. Perbaiki barang, jumlah, harga, atau catatan terlebih dahulu.",
  );
  const stock = stockForDeliveryEdit(s, old.id),
    issue = readyStockIssues(stock, c.lines, old.date)[0];
  assert(!issue, issue?.message ?? "Periksa stok pengganti.");
  for (const line of c.lines) {
    const lot = stock.lots.find((l) => l.id === line.lotId)!;
    const origin =
      stock.batches.find((b) => b.id === lot.batchId)?.date ??
      stock.movements.find(
        (m) =>
          m.lotId === lot.id &&
          (m.from === "opening" || m.from === "production"),
      )?.date;
    assert(
      !origin || origin <= old.date,
      "Produk pengganti belum tersedia pada tanggal pengiriman tersebut.",
    );
  }
  validateOrderFulfillment(
    stock,
    old.orderId,
    "outlet",
    old.outletId,
    old.date,
    c.lines,
    "delivery",
  );
  const lines = c.lines.map((line) => ({
    ...line,
    id: randomUUID(),
    stockTaken: takeReadyStock(
      stock.lots.find((l) => l.id === line.lotId)!,
      line.qty,
      old.date,
    ),
    sold: 0,
    returned: 0,
    damaged: 0,
  }));
  s.lots = stock.lots;
  s.deliveries[s.deliveries.findIndex((d) => d.id === old.id)] = {
    ...old,
    note: c.note,
    lines,
  };
}
