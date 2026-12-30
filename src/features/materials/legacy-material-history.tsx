import Link from "next/link";
import type { State } from "@/lib/domain/types";
import { DataTable } from "@/components/data/data-table";
import { dateLabel, number, rupiah } from "@/lib/formatting";

export function LegacyMaterialHistory({ state }: { state: State }) {
  const movements = state.movements.filter(
    (move) => move.itemType === "material",
  );
  if (!movements.length) return null;
  return (
    <details className="panel commitment-history">
      <summary>Arsip persediaan bahan sebelumnya</summary>
      <p className="inline-note">
        Catatan stok lama tetap tersimpan. Pembelian baru menggunakan catatan
        belanja per tanggal.
      </p>
      <DataTable
        title="Riwayat persediaan lama"
        path="/materials"
        searchable={false}
        columns={["Tanggal", "Bahan", "Jumlah", "Nilai", "Sumber"]}
        rows={[...movements].reverse().map((move) => {
          const material = state.materials.find(
            (item) => item.id === move.itemId,
          );
          return {
            id: move.id,
            cells: [
              dateLabel(move.date),
              material?.name,
              `${number(move.qty)} ${material?.unit ?? ""}`,
              rupiah(move.cost),
              <Link
                key="source"
                className="table-action"
                href={`/records/${move.source}`}
              >
                Rincian →
              </Link>,
            ],
          };
        })}
      />
    </details>
  );
}
