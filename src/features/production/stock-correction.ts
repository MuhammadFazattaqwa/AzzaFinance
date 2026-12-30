import type { State } from "@/lib/domain/types";
import { exact } from "@/lib/domain/finance";

export function productionStockCorrection(state: State, lotId: string) {
  const lot = state.lots.find((item) => item.id === lotId);
  const batch = state.batches.find((item) => item.id === lot?.batchId);
  const moves = state.movements.filter(
    (move) => move.itemType === "product" && move.lotId === lotId,
  );
  const originDate =
    batch?.date ??
    moves.find((move) => ["production", "opening"].includes(move.from))?.date;
  const latestMovement = moves.at(-1);
  const minimum = Math.max(
    1,
    (lot?.qty ?? 0) -
      (lot?.ready ?? 0) +
      (lot?.returnedStock ?? []).reduce((n, r) => n + r.qty, 0),
  );
  const used =
    state.deliveries.some((delivery) =>
      delivery.lines.some((line) => line.lotId === lotId),
    ) ||
    state.sales.some((sale) => sale.lotId === lotId) ||
    state.losses.some((loss) => loss.lotId === lotId);
  const balance = moves.reduce(
    (total, move) =>
      total.plus(
        move.to === "warehouse"
          ? move.qty
          : move.from === "warehouse"
            ? exact(move.qty).negated()
            : 0,
      ),
    exact(0),
  );
  let reason = "";
  if (!lot || !originDate || !latestMovement)
    reason =
      "Riwayat stok produk tidak lengkap. Periksa sumber produksi terlebih dahulu.";
  else if (!balance.eq(lot.ready))
    reason =
      "Saldo stok produk tidak cocok dengan riwayat. Periksa pergerakan stok terlebih dahulu.";
  else if (
    state.periods.some(
      (period) =>
        period.status === "locked" &&
        (period.date === originDate ||
          moves.some((move) => move.date === period.date)),
    )
  )
    reason =
      "Periode terkait stok ini sudah dikunci. Pemilik perlu meninjau penguncian periode sebelum koreksi.";
  else if (used && !lot.uncosted && lot.totalCost !== 0)
    reason =
      "Produk dengan biaya terinci sudah dikirim atau terjual. Koreksi memerlukan penyesuaian biaya historis; jumlahnya belum dapat diubah melalui formulir ini.";
  return {
    eligible: !reason,
    reason,
    lot,
    batch,
    originDate,
    latestMovement,
    minimum,
  };
}

export function productionStockCorrectionInput(state: State, lotId: string) {
  const detail = productionStockCorrection(state, lotId);
  if (!detail.eligible || !detail.lot || !detail.latestMovement) return null;
  return {
    correctLotId: lotId,
    productId: detail.lot.productId,
    qty: detail.lot.qty,
    value: detail.lot.totalCost,
    estimated: detail.lot.estimated,
    expiresOn: detail.lot.expiresOn,
    expectedQty: detail.lot.qty,
    expectedReady: detail.lot.ready,
    expectedDisposed: detail.lot.disposed,
    expectedDisposedCost: detail.lot.disposedCost,
    expectedMovementId: detail.latestMovement.id,
  };
}
