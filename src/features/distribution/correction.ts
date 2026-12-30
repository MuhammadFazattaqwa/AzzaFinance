import type { Delivery, State } from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";
import { sum } from "@/lib/domain/finance";
export function deliveryStamp(d: Delivery) {
  return JSON.stringify([
    d.id,
    d.date,
    d.outletId,
    d.orderId ?? "",
    d.note,
    d.lines.map((l) => [
      l.id,
      l.lotId,
      l.qty,
      l.price,
      l.sold,
      l.returned,
      l.damaged,
      l.stockTaken?.map((t) => [t.returnedId, t.qty]) ?? null,
    ]),
  ]);
}
export function deliveryEditability(s: State, id: string) {
  const delivery = s.deliveries.find((d) => d.id === id);
  let reason = "";
  if (!delivery) reason = "Pengiriman tidak ditemukan.";
  else if (
    s.reconciliations.some((r) => r.deliveryId === id) ||
    delivery.lines.some((l) => l.sold + l.returned + l.damaged > 0)
  )
    reason =
      "Pengiriman sudah direkonsiliasi. Perubahan memerlukan koreksi penjualan/retur/setoran terkait.";
  else if (
    s.periods.some((p) => p.date === delivery.date && p.status === "locked")
  )
    reason =
      "Tanggal pengiriman dikunci. Pemilik perlu meninjau periode sebelum koreksi.";
  else {
    const restored = new Map<string, number>();
    for (const line of delivery.lines) {
      const lot = s.lots.find((l) => l.id === line.lotId);
      if (!lot) {
        reason = "Sumber stok pengiriman tidak lengkap.";
        break;
      }
      if (!line.stockTaken && lot.expiresOn < delivery.date) {
        reason =
          "Sumber retur pada pengiriman lama belum memiliki rincian pemakaian. Periksa riwayat sebelum koreksi.";
        break;
      }
      if (sum((line.stockTaken ?? []).map((t) => t.qty)) > line.qty) {
        reason = "Rincian stok pengiriman tidak seimbang.";
        break;
      }
      for (const taken of line.stockTaken ?? []) {
        const bucket = lot.returnedStock?.find(
            (r) => r.id === taken.returnedId,
          ),
          key = `${lot.id}/${taken.returnedId}`,
          qty = (restored.get(key) ?? 0) + taken.qty;
        if (
          !bucket ||
          !Number.isSafeInteger(taken.qty) ||
          taken.qty < 0 ||
          bucket.qty + qty > bucket.receivedQty
        ) {
          reason =
            "Riwayat pemakaian stok retur perlu diperiksa sebelum koreksi.";
          break;
        }
        restored.set(key, qty);
      }
    }
  }
  return { eligible: !reason, reason, delivery };
}
export function stockForDeliveryEdit(s: State, id: string) {
  const detail = deliveryEditability(s, id);
  assert(detail.eligible && detail.delivery, detail.reason);
  const copy = structuredClone(s),
    delivery = copy.deliveries.find((d) => d.id === id)!;
  for (const line of delivery.lines) {
    const lot = copy.lots.find((l) => l.id === line.lotId)!;
    lot.ready += line.qty;
    for (const taken of line.stockTaken ?? [])
      lot.returnedStock!.find((r) => r.id === taken.returnedId)!.qty +=
        taken.qty;
  }
  copy.deliveries = copy.deliveries.filter((d) => d.id !== id);
  return copy;
}
export function deliveryEditInput(s: State, id: string) {
  const { eligible, delivery } = deliveryEditability(s, id);
  if (!eligible || !delivery) return null;
  return {
    deliveryId: id,
    expectedStamp: deliveryStamp(delivery),
    date: delivery.date,
    outletId: delivery.outletId,
    note: delivery.note,
    lines: delivery.lines.map((l) => ({
      lotId: l.lotId,
      qty: l.qty,
      price: l.price,
    })),
    reason: "Salah memasukkan barang atau jumlah pengiriman.",
  };
}
