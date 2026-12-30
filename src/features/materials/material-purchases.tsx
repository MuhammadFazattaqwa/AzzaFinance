import { DataTable, type TableColumn } from "@/components/data/data-table";
import { CommandButton } from "@/components/forms/command-form";
import type { State } from "@/lib/domain/types";
import { rupiah, number, dateLabel } from "@/lib/formatting";
import { FollowPurchaseDay } from "./follow-purchase-day";
import {
  dailyMaterialPurchases,
  materialPurchaseDate,
} from "./daily-purchases";

const columns: TableColumn[] = [
  { label: "Bahan", width: "30%" },
  { label: "Jumlah dibeli", align: "right", width: "18%" },
  { label: "Total belanja", align: "right", width: "22%" },
  { label: "Harga acuan", align: "right", width: "18%" },
  { label: "Tindakan", align: "right", width: "12%" },
];
export function MaterialPurchases({
  state,
  query = {},
}: {
  state: State;
  query?: Record<string, string | undefined>;
}) {
  const date = materialPurchaseDate(query.date),
    daily = dailyMaterialPurchases(state, date);
  return (
    <>
      <FollowPurchaseDay date={date} enabled={!query.date} />
      <form action="/materials" className="material-date-form">
        <label className="form-field">
          <span>Tanggal belanja</span>
          <input
            key={date}
            type="date"
            name="date"
            defaultValue={date}
            required
          />
        </label>
        <button type="submit" className="button button-secondary">
          Tampilkan
        </button>
        <p>
          {dateLabel(date)} · total belanja{" "}
          <strong>{rupiah(daily.total)}</strong>
        </p>
      </form>
      <DataTable
        title="Belanja bahan"
        path="/materials"
        query={{ ...query, date }}
        columns={columns}
        compact
        rows={daily.materials.map(({ material, qty, amount }) => {
          const reference =
            material.referencePrice === undefined
              ? "—"
              : rupiah(material.referencePrice);
          const action = (
            <CommandButton
              kind="material"
              state={state}
              initial={material}
              label="Ubah"
              variant="ghost"
              small
            />
          );
          const quantity = (
            <span
              className={`inventory-stock${Number(qty) === 0 ? " inventory-zero" : ""}`}
            >
              <span>{number(qty)}</span>
              <small>{material.unit}</small>
            </span>
          );
          return {
            id: material.id,
            search: material.name,
            cells: [
              <strong className="inventory-material-name" key="name">
                {material.name}
              </strong>,
              quantity,
              <span className="money" key="amount">
                {rupiah(amount)}
              </span>,
              <span className="money" key="reference">
                {reference}
              </span>,
              action,
            ],
            mobile: (
              <article
                className="inventory-mobile-card"
                aria-label={material.name}
              >
                <div className="inventory-mobile-heading">
                  <div>
                    <h3>{material.name}</h3>
                    <p>
                      <span className="subtle">Dibeli</span> {quantity}
                    </p>
                  </div>
                  {action}
                </div>
                <dl>
                  <div>
                    <dt>Total belanja</dt>
                    <dd>{rupiah(amount)}</dd>
                  </div>
                  <div>
                    <dt>Harga acuan</dt>
                    <dd>{reference}</dd>
                  </div>
                </dl>
              </article>
            ),
          };
        })}
      />
      <p className="inline-note">
        Jumlah hanya untuk tanggal yang dipilih. Tanggal lain mulai dari 0 jika
        belum ada pembelian; riwayat sebelumnya tetap tersimpan.
      </p>
    </>
  );
}
