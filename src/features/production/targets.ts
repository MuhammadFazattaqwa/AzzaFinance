import type { ProductionTarget, State } from "@/lib/domain/types";
import { productStock } from "@/lib/domain/product-stock";
import { assert } from "@/lib/domain/errors";
export function productionTargets(
  s: State,
  outputs: { productId: string; qty: number; expectedReady?: number }[],
  date: string,
): ProductionTarget[] {
  return outputs.map((output) => {
    const stock = productStock(s, output.productId, date);
    return {
      productId: output.productId,
      targetQty: output.qty,
      returnedQty: stock.returned,
      otherReadyQty: stock.other,
      stockBefore: stock.available,
      producedQty: Math.max(0, output.qty - stock.available),
    };
  });
}
export function validateProductionTargets(
  s: State,
  outputs: { productId: string; qty: number; expectedReady?: number }[],
  date: string,
) {
  assert(
    new Set(outputs.map((o) => o.productId)).size === outputs.length,
    "Satu produk cukup satu target. Gabungkan baris produk yang sama.",
  );
  const rows = productionTargets(s, outputs, date);
  for (const [index, row] of rows.entries()) {
    assert(
      s.products.some((p) => p.id === row.productId && p.active),
      "Pilih produk yang masih aktif.",
    );
    assert(
      outputs[index].expectedReady === row.stockBefore,
      "Stok siap berubah. Muat ulang dan periksa perhitungan produksi sebelum menyimpan.",
    );
    assert(
      row.targetQty >= row.stockBefore,
      "Stok siap yang ada melebihi target. Stok tidak dihapus otomatis; periksa stok atau naikkan target.",
    );
    assert(
      !s.movements.some(
        (m) =>
          m.itemType === "product" &&
          m.itemId === row.productId &&
          m.date > date,
      ),
      "Sudah ada pergerakan stok setelah tanggal produksi ini. Gunakan tanggal terbaru agar target stok tidak salah.",
    );
  }
  assert(
    rows.some((r) => r.producedQty > 0),
    "Stok siap sudah memenuhi target. Tidak ada produksi baru yang perlu dicatat.",
  );
  return rows;
}
