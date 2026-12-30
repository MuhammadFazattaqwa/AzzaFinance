import { z } from "zod";
import type { State } from "@/lib/domain/types";
import {
  exact,
  round,
  sum,
  saleDue,
  receiptFree,
  receiptNet,
  remainingQty,
} from "@/lib/domain/finance";

export const bookFilterSchema = z.object({
  date: z.iso.date(),
  received: z.iso.date(),
  outlet: z.string().uuid().optional(),
  q: z.string().max(120).default(""),
});
export type BookFilter = z.infer<typeof bookFilterSchema>;
export function dailyBook(s: State, input: BookFilter) {
  const filter = bookFilterSchema.parse(input);
  const deliveries = s.deliveries.filter((d) => d.date === filter.date);
  const receipts = s.receipts.filter((r) => r.date === filter.received);
  const offsets = s.offsets.filter((o) => o.date === filter.received);
  const activeIds = new Set([
    ...deliveries.map((d) => d.outletId),
    ...receipts.map((r) => r.outletId),
    ...offsets.map((o) => o.outletId),
  ]);
  const rows = s.outlets
    .filter(
      (o) =>
        activeIds.has(o.id) &&
        (!filter.outlet || o.id === filter.outlet) &&
        o.name
          .toLocaleLowerCase("id")
          .includes(filter.q.toLocaleLowerCase("id")),
    )
    .map((outlet) => {
      const ds = deliveries.filter((d) => d.outletId === outlet.id),
        rs = receipts.filter((r) => r.outletId === outlet.id);
      const sources = new Set(
        s.reconciliations
          .filter((r) => ds.some((d) => d.id === r.deliveryId))
          .map((r) => r.id),
      );
      const sales = s.sales.filter((x) => sources.has(x.source));
      const items = s.products.flatMap((product) => {
        const lines = ds
          .flatMap((d) => d.lines)
          .filter(
            (l) =>
              s.lots.find((lot) => lot.id === l.lotId)?.productId ===
              product.id,
          );
        if (!lines.length) return [];
        return [
          {
            productId: product.id,
            name: product.name,
            unit: product.unit,
            sent: sum(lines.map((l) => l.qty)),
            sold: sum(lines.map((l) => l.sold)),
            returned: sum(lines.map((l) => l.returned)),
            damaged: sum(lines.map((l) => l.damaged)),
            remaining: sum(lines.map(remainingQty)),
            potential: sum(lines.map((l) => round(exact(l.qty).mul(l.price)))),
            revenue: sum(
              sales
                .filter((x) => x.productId === product.id)
                .map((x) => x.amount),
            ),
          },
        ];
      });
      return {
        id: outlet.id,
        name: outlet.name,
        deliveries: ds,
        receipts: rs,
        items,
        revenue: sum(sales.map((x) => x.amount)),
        received: sum(rs.map((x) => receiptNet(s, x.id))),
        deducted: sum(
          offsets.filter((o) => o.outletId === outlet.id).map((o) => o.amount),
        ),
        allocated: sum(
          s.allocations
            .filter((a) => sales.some((x) => x.id === a.saleId))
            .map((a) => a.amount),
        ),
        receivable: sum(sales.map((x) => saleDue(s, x.id))),
        unallocated: sum(rs.map((x) => receiptFree(s, x.id))),
        open: ds.some((d) => d.lines.some((l) => remainingQty(l) > 0)),
      };
    });
  const productIds = new Set(
    rows.flatMap((row) => row.items.map((i) => i.productId)),
  );
  const products = s.products
    .filter((p) => productIds.has(p.id))
    .map((p) => {
      const items = rows
        .flatMap((r) => r.items)
        .filter((i) => i.productId === p.id);
      return {
        id: p.id,
        name: p.name,
        unit: p.unit,
        sent: sum(items.map((i) => i.sent)),
        sold: sum(items.map((i) => i.sold)),
        returned: sum(items.map((i) => i.returned)),
        damaged: sum(items.map((i) => i.damaged)),
        remaining: sum(items.map((i) => i.remaining)),
        revenue: sum(items.map((i) => i.revenue)),
      };
    });
  return {
    filter,
    rows,
    products,
    revenue: sum(rows.map((r) => r.revenue)),
    received: sum(rows.map((r) => r.received)),
    deducted: sum(rows.map((r) => r.deducted)),
    receivable: sum(rows.map((r) => r.receivable)),
    unallocated: sum(rows.map((r) => r.unallocated)),
    pending: rows.filter((r) => r.open).length,
  };
}
export function dailyBookCsv(book: ReturnType<typeof dailyBook>) {
  const headers = [
    "tanggal_pengiriman",
    "tanggal_uang_diterima",
    "toko",
    ...book.products.flatMap((p) => [
      `${p.name} (${p.unit}) - kirim`,
      `${p.name} - terjual`,
      `${p.name} - retur_barang`,
      `${p.name} - rusak`,
      `${p.name} - sisa_di_toko`,
      `${p.name} - omzet_rp`,
    ]),
    "omzet_terkonfirmasi_rp",
    "setoran_diterima_rp",
    "potongan_tanggungan_nonkas_rp",
    "piutang_pengiriman_ini_saat_ini_rp",
    "setoran_belum_dialokasikan_rp",
    "status_barang",
  ];
  const rows = book.rows.map((r) => [
    book.filter.date,
    book.filter.received,
    r.name,
    ...book.products.flatMap((p) => {
      const item = r.items.find((i) => i.productId === p.id);
      return item
        ? [
            item.sent,
            item.sold,
            item.returned,
            item.damaged,
            item.remaining,
            item.revenue,
          ]
        : [0, 0, 0, 0, 0, 0];
    }),
    r.revenue,
    r.received,
    r.deducted,
    r.receivable,
    r.unallocated,
    r.open ? "belum_lengkap" : "selesai",
  ]);
  return { headers, rows };
}
