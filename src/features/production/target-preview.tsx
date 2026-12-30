import type { ProductionTarget, State } from "@/lib/domain/types";
import { number } from "@/lib/formatting";
export function ProductionTargetPreview({
  state,
  rows,
}: {
  state: State;
  rows: ProductionTarget[];
}) {
  if (!rows.length) return null;
  return (
    <section
      className="production-target-preview"
      aria-label="Perhitungan produksi"
    >
      {rows.map((row, index) => (
        <article key={`${row.productId}-${index}`}>
          <h4>{state.products.find((p) => p.id === row.productId)?.name}</h4>
          <dl>
            <div>
              <dt>Target stok siap</dt>
              <dd>{number(row.targetQty)}</dd>
            </div>
            <div>
              <dt>Retur layak</dt>
              <dd>{number(row.returnedQty)}</dd>
            </div>
            <div>
              <dt>Stok siap lain</dt>
              <dd>{number(row.otherReadyQty)}</dd>
            </div>
            <div className="production-target-total">
              <dt>Produksi baru</dt>
              <dd>{number(row.producedQty)}</dd>
            </div>
            <div>
              <dt>Stok siap setelah produksi</dt>
              <dd>{number(row.stockBefore + row.producedQty)}</dd>
            </div>
          </dl>
          <p>
            {number(row.returnedQty)} retur + {number(row.otherReadyQty)} stok
            lain + {number(row.producedQty)} produksi baru ={" "}
            {number(row.stockBefore + row.producedQty)} stok siap.
          </p>
          {row.stockBefore > row.targetQty && (
            <p className="text-danger">
              Stok siap sudah melebihi target. Tidak ada barang yang dihapus
              otomatis.
            </p>
          )}
        </article>
      ))}
    </section>
  );
}
