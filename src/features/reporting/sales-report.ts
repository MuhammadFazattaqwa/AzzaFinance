import type { Sale, State } from "@/lib/domain/types";
export function salesReportRows(s: State, sales: Sale[]) {
  return sales.map((sale) => {
    const outlet =
      s.outlets.find((o) => o.id === sale.outletId)?.name ??
      "Lapak / pelanggan";
    const product = s.products.find((p) => p.id === sale.productId);
    return {
      ...sale,
      outlet,
      productName: product?.name ?? "Produk",
      unit: product?.unit ?? "",
      search: product?.name ?? "Produk",
    };
  });
}
export function salesReportCsv(s: State, sales: Sale[]) {
  return {
    headers: [
      "tanggal_penjualan",
      "lapak_pelanggan",
      "produk",
      "qty",
      "satuan",
      "harga_setoran_per_unit_rp",
      "omzet_rp",
      "sumber_id",
    ],
    rows: salesReportRows(s, sales).map((x) => [
      x.date,
      x.outlet,
      x.productName,
      x.qty,
      x.unit,
      x.price,
      x.amount,
      x.source,
    ]),
  };
}
