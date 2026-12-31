import type { State } from "@/lib/domain/types";
import { nextDayReturnDate } from "./return-policy";
import { assert } from "@/lib/domain/errors";

export function legacyReturnRecovery(s: State, lotId: string, date: string) {
  const lot = s.lots.find((l) => l.id === lotId);
  const records: { source: string; qty: number; date: string }[] = [];
  let reason = "";
  const moves = s.movements.filter(
    (m) => m.lotId === lotId && m.itemType === "product",
  );
  if (!lot) reason = "Lot tidak ditemukan.";
  else {
    for (const r of s.reconciliations) {
      const delivery = s.deliveries.find((d) => d.id === r.deliveryId);
      const ids = new Set(
        delivery?.lines.filter((l) => l.lotId === lotId).map((l) => l.id),
      );
      const lines = r.lines.filter((l) => ids.has(l.lineId) && l.returned > 0);
      if (
        !lines.length ||
        (lot.returnedStock ?? []).some((b) => b.source === r.id)
      )
        continue;
      if (
        r.returnPolicy ||
        lines.some((l) => !l.saleable || l.returnedExpiresOn)
      ) {
        reason =
          "Rincian retur tidak lengkap; perlu diperiksa sebelum pemulihan.";
        break;
      }
      const qty = lines.reduce((n, l) => n + l.returned, 0);
      const received = moves.filter(
        (m) =>
          m.source === r.id &&
          m.from === `outlet:${delivery!.outletId}` &&
          m.to === "warehouse",
      );
      if (
        !Number.isSafeInteger(qty) ||
        qty <= 0 ||
        received.reduce((n, m) => n + Number(m.qty), 0) !== qty ||
        received.some((m) => m.date !== r.date)
      ) {
        reason = "Riwayat penerimaan retur belum cocok dengan stok.";
        break;
      }
      const availableOn = nextDayReturnDate(r.salesDate, r.date);
      if (availableOn !== date) {
        reason = "Retur lama ini bukan untuk hari pemakaian yang dipilih.";
        break;
      }
      if (
        s.periods.some(
          (p) =>
            p.status === "locked" && [r.date, availableOn].includes(p.date),
        )
      ) {
        reason = "Periode retur dikunci. Tinjau periode sebelum pemulihan.";
        break;
      }
      records.push({ source: r.id, qty, date: availableOn });
    }
    if (!reason && !records.length)
      reason = "Tidak ada rincian retur lama yang perlu dipulihkan.";
    const first = moves.findIndex(
      (m) => records.some((r) => r.source === m.source) && m.to === "warehouse",
    );
    if (
      !reason &&
      moves.slice(first + 1).some((m) => m.from === "warehouse" || m.reversalOf)
    )
      reason =
        "Stok sudah keluar setelah retur lama. Sisa retur perlu ditinjau agar tidak terhitung dua kali.";
    const physical = moves.reduce(
      (n, m) =>
        n +
        (m.to === "warehouse"
          ? Number(m.qty)
          : m.from === "warehouse"
            ? -Number(m.qty)
            : 0),
      0,
    );
    const tracked = (lot.returnedStock ?? []).reduce((n, r) => n + r.qty, 0);
    if (
      !reason &&
      (physical !== lot.ready ||
        tracked + records.reduce((n, r) => n + r.qty, 0) > lot.ready)
    )
      reason = "Saldo fisik tidak cocok untuk memulihkan rincian retur.";
  }
  const qty = records.reduce((n, r) => n + r.qty, 0);
  const stamp = JSON.stringify([lot, records, moves.map((m) => m.id)]);
  return { eligible: !reason, reason, lot, records, qty, stamp };
}

export function legacyReturnRecoveryInput(
  s: State,
  lotId: string,
  date: string,
) {
  const detail = legacyReturnRecovery(s, lotId, date);
  if (!detail.eligible || !detail.lot) return null;
  const l = detail.lot;
  return {
    recoverReturnLotId: lotId,
    returnRecoveryStamp: detail.stamp,
    productId: l.productId,
    qty: l.qty,
    value: l.totalCost,
    estimated: l.estimated,
    expiresOn: l.expiresOn,
    reason:
      "Pulihkan rincian retur layak lama; jumlah barang dan transaksi tetap.",
  };
}

export function assertReturnRecoveryOnly(
  before: State,
  after: State,
  lotId: string,
) {
  for (const key of Object.keys(before) as (keyof State)[]) {
    if (["lots", "operations", "audit", "revision"].includes(key)) continue;
    assert(
      JSON.stringify(before[key]) === JSON.stringify(after[key]),
      "Pemulihan tidak boleh mengubah transaksi lain.",
    );
  }
  assert(
    before.lots.length === after.lots.length,
    "Pemulihan tidak boleh menambah lot.",
  );
  for (const old of before.lots) {
    const next = after.lots.find((l) => l.id === old.id);
    assert(next, "Lot asal hilang.");
    if (old.id === lotId) {
      const { returnedStock: oldReturns, ...original } = old,
        { returnedStock: newReturns, ...current } = next;
      assert(
        JSON.stringify(original) === JSON.stringify(current),
        "Jumlah dan nilai stok harus tetap.",
      );
      assert(
        JSON.stringify(
          (newReturns ?? []).slice(0, (oldReturns ?? []).length),
        ) === JSON.stringify(oldReturns ?? []),
        "Rincian retur sebelumnya harus tetap.",
      );
    } else
      assert(
        JSON.stringify(old) === JSON.stringify(next),
        "Lot lain tidak boleh berubah.",
      );
  }
}
