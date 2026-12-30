import { DataTable, type TableColumn } from "@/components/data/data-table";
import { CommandButton } from "@/components/forms/command-form";
import type { State } from "@/lib/domain/types";
import { exact, round } from "@/lib/domain/finance";
import { number, rupiah } from "@/lib/formatting";

const columns: TableColumn[] = [
  { label: "Bahan", width: "26%" },
  { label: "Stok tercatat", align: "right", width: "14%" },
  { label: "Harga acuan", align: "right", width: "16%" },
  { label: "Biaya rata-rata", align: "right", width: "16%" },
  { label: "Nilai persediaan", align: "right", width: "18%" },
  { label: "Tindakan", align: "right", width: "10%" },
];

export function MaterialInventory({
  state,
  query = {},
}: {
  state: State;
  query?: Record<string, string | undefined>;
}) {
  return (
    <DataTable
      title="Persediaan bahan"
      columns={columns}
      path="/materials"
      query={query}
      compact
      rows={state.materials.map((material) => {
        const reference =
          material.referencePrice === undefined
            ? "—"
            : rupiah(material.referencePrice);
        const average =
          Number(material.qty) > 0
            ? rupiah(round(exact(material.value).div(material.qty)))
            : "—";
        const value = rupiah(material.value);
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
        const stock = (
          <span
            className={`inventory-stock${Number(material.qty) === 0 ? " inventory-zero" : ""}`}
          >
            <span>{number(material.qty)}</span>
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
            stock,
            <span className="money" key="reference">
              {reference}
            </span>,
            <span className="money" key="average">
              {average}
            </span>,
            <span className="money" key="value">
              {value}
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
                    <span className="subtle">Tercatat</span> {stock}
                  </p>
                </div>
                {action}
              </div>
              <dl>
                <div>
                  <dt>Harga acuan</dt>
                  <dd>{reference}</dd>
                </div>
                <div>
                  <dt>Biaya rata-rata</dt>
                  <dd>{average}</dd>
                </div>
                <div>
                  <dt>Nilai persediaan</dt>
                  <dd>{value}</dd>
                </div>
              </dl>
            </article>
          ),
        };
      })}
    />
  );
}
