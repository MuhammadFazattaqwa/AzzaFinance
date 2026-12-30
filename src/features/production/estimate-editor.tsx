"use client";
import Link from "next/link";
import { useState, useRef } from "react";
import { Plus, Trash2, Save, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { State } from "@/lib/domain/types";
import { TemplatePurchaseButton } from "@/features/materials/template-purchase-button";
import { rupiah, today, dateLabel } from "@/lib/formatting";
import {
  calculateEstimate,
  estimateSchema,
  photoExample,
  initialSavedEstimate,
  type ProductionEstimate,
} from "./estimate";
type Saved = { id: string; date: string; payload: Record<string, unknown> };
export function EstimateEditor({
  saved,
  purchaseState,
}: {
  saved: Saved[];
  purchaseState?: State;
}) {
  const [initial] = useState(() => initialSavedEstimate(saved));
  const [data, setData] = useState<ProductionEstimate>(initial.data),
    [savedId, setSavedId] = useState<string | undefined>(initial.id),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const key = useRef(crypto.randomUUID());
  let result: ReturnType<typeof calculateEstimate> | null = null;
  try {
    result = calculateEstimate(data);
  } catch {
    /* Incomplete fields remain editable; authoritative validation also runs on save. */
  }
  function change(next: ProductionEstimate) {
    setData(next);
    key.current = crypto.randomUUID();
    setMessage("");
    setError("");
  }
  async function save() {
    setError("");
    if (!result) {
      setError(
        "Lengkapi nama, jumlah, harga, dan pemakaian. Pemakaian tidak boleh melebihi pembelian.",
      );
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "draft",
          key: key.current,
          date: today(),
          kind: "productionEstimate",
          id: savedId,
          payload: result.data,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error);
        return;
      }
      if (!savedId) setSavedId(body.sourceId);
      setMessage("Template produksi tersimpan.");
      key.current = crypto.randomUUID();
    } catch {
      setError(
        "Gagal menyimpan. Input tetap tersedia; periksa koneksi dan coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  const money = (v: number | undefined | null) => (v == null ? "—" : rupiah(v));
  return (
    <div className="module-content">
      <div className="info-banner">
        <span>
          <strong>Template perhitungan produksi</strong>Sesuaikan jumlah dan
          harga untuk satu siklus. Produksi, pembelian, dan stok aktual dicatat
          terpisah.
        </span>
      </div>
      <div className="estimate-toolbar">
        <label className="form-field">
          <span>Nama template</span>
          <input
            value={data.title}
            onChange={(e) => change({ ...data, title: e.target.value })}
            maxLength={120}
          />
        </label>
        <label className="form-field">
          <span>Buka template tersimpan</span>
          <select
            aria-label="Buka template tersimpan"
            value={savedId ?? ""}
            onChange={(e) => {
              const item = saved.find((s) => s.id === e.target.value);
              if (!item) return;
              const parsed = estimateSchema.safeParse(item.payload);
              if (parsed.success) {
                change(parsed.data);
                setSavedId(item.id);
              }
            }}
          >
            <option value="">Pilih simulasi…</option>
            {saved.map((s) => (
              <option value={s.id} key={s.id}>
                {String(s.payload.title ?? "Simulasi produksi")} ·{" "}
                {dateLabel(s.date)}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="secondary"
          onClick={() => {
            change(photoExample());
            setSavedId(undefined);
          }}
        >
          Gunakan contoh foto
        </Button>
      </div>
      <section className="panel estimate-panel">
        <div className="panel-header">
          <div>
            <h2>Hasil produksi & potensi omzet</h2>
            <p className="subtle">
              Jumlah dan harga mengikuti satuan pada catatan Anda; tidak ada
              konversi satuan otomatis.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              change({
                ...data,
                products: [...data.products, { name: "", qty: 0, price: 0 }],
              })
            }
          >
            <Plus size={15} />
            Tambah produk
          </Button>
        </div>
        <div className="estimate-rows">
          {data.products.map((p, i) => (
            <fieldset className="estimate-line" key={i}>
              <legend>Produk {i + 1}</legend>
              <label className="form-field">
                <span>Jenis produk</span>
                <input
                  aria-label={`Produk ${i + 1} nama`}
                  value={p.name}
                  maxLength={120}
                  onChange={(e) =>
                    change({
                      ...data,
                      products: data.products.map((l, j) =>
                        i === j ? { ...l, name: e.target.value } : l,
                      ),
                    })
                  }
                />
              </label>
              <label className="form-field">
                <span>Jumlah produksi</span>
                <input
                  aria-label={`Produk ${i + 1} jumlah`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={p.qty}
                  onChange={(e) =>
                    change({
                      ...data,
                      products: data.products.map((l, j) =>
                        i === j ? { ...l, qty: Number(e.target.value) } : l,
                      ),
                    })
                  }
                />
              </label>
              <label className="form-field">
                <span>Harga per satuan (Rp)</span>
                <input
                  aria-label={`Produk ${i + 1} harga`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={p.price}
                  onChange={(e) =>
                    change({
                      ...data,
                      products: data.products.map((l, j) =>
                        i === j ? { ...l, price: Number(e.target.value) } : l,
                      ),
                    })
                  }
                />
              </label>
              <div className="estimate-value">
                <small>Potensi omzet</small>
                <strong>{money(result?.products[i]?.total)}</strong>
              </div>
              <button
                className="icon-button text-danger"
                aria-label={`Hapus produk ${i + 1}`}
                disabled={data.products.length === 1}
                onClick={() =>
                  change({
                    ...data,
                    products: data.products.filter((_, j) => i !== j),
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </fieldset>
          ))}
        </div>
        <div className="estimate-subtotal">
          <span>Total potensi omzet</span>
          <strong>{money(result?.potential)}</strong>
        </div>
      </section>
      <section className="panel estimate-panel">
        <div className="panel-header">
          <div>
            <h2>Modal & pemakaian bahan</h2>
            <p className="subtle">
              Kebutuhan per hari menjadi target belanja. Saat membuat pembelian,
              sisa bahan akan mengurangi jumlah yang perlu dibeli. Pemakaian di
              sini hanya untuk simulasi.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              change({
                ...data,
                materials: [
                  ...data.materials,
                  { name: "", qty: "1", usedQty: "1", price: 0 },
                ],
              })
            }
          >
            <Plus size={15} />
            Tambah bahan
          </Button>
        </div>
        <div className="estimate-rows">
          {data.materials.map((m, i) => (
            <fieldset className="estimate-line material-estimate" key={i}>
              <legend>Bahan {i + 1}</legend>
              <label className="form-field">
                <span>Nama bahan</span>
                <input
                  aria-label={`Bahan ${i + 1} nama`}
                  value={m.name}
                  maxLength={120}
                  onChange={(e) =>
                    change({
                      ...data,
                      materials: data.materials.map((l, j) =>
                        i === j ? { ...l, name: e.target.value } : l,
                      ),
                    })
                  }
                />
              </label>
              <label className="form-field">
                <span>Kebutuhan per hari</span>
                <input
                  aria-label={`Bahan ${i + 1} dibeli`}
                  type="number"
                  inputMode="decimal"
                  min="0.001"
                  step="0.001"
                  value={m.qty}
                  onChange={(e) =>
                    change({
                      ...data,
                      materials: data.materials.map((l, j) =>
                        i === j ? { ...l, qty: e.target.value } : l,
                      ),
                    })
                  }
                />
              </label>
              <label className="form-field">
                <span>Harga per satuan (Rp)</span>
                <input
                  aria-label={`Bahan ${i + 1} harga`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={m.price}
                  onChange={(e) =>
                    change({
                      ...data,
                      materials: data.materials.map((l, j) =>
                        i === j ? { ...l, price: Number(e.target.value) } : l,
                      ),
                    })
                  }
                />
              </label>
              <label className="form-field">
                <span>Dipakai per siklus</span>
                <input
                  aria-label={`Bahan ${i + 1} dipakai`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max={m.qty}
                  step="0.001"
                  value={m.usedQty}
                  onChange={(e) =>
                    change({
                      ...data,
                      materials: data.materials.map((l, j) =>
                        i === j ? { ...l, usedQty: e.target.value } : l,
                      ),
                    })
                  }
                />
              </label>
              <div className="estimate-value">
                <small>Biaya terpakai</small>
                <strong>{money(result?.materials[i]?.consumed)}</strong>
                <small>Pembelian {money(result?.materials[i]?.purchase)}</small>
              </div>
              <button
                className="icon-button text-danger"
                aria-label={`Hapus bahan ${i + 1}`}
                disabled={data.materials.length === 1}
                onClick={() =>
                  change({
                    ...data,
                    materials: data.materials.filter((_, j) => i !== j),
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </fieldset>
          ))}
        </div>
        <div className="estimate-subtotal">
          <span>
            Total pembelian <strong>{money(result?.purchases)}</strong>
          </span>
          <span>
            Biaya bahan terpakai <strong>{money(result?.consumed)}</strong>
          </span>
          <span>
            Nilai bahan tersisa <strong>{money(result?.remaining)}</strong>
          </span>
        </div>
      </section>
      <section className="panel detail-panel">
        <div className="form-grid">
          <label className="form-field">
            <span>Biaya tambahan per siklus (Rp)</span>
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={data.additionalCost}
              onChange={(e) =>
                change({ ...data, additionalCost: Number(e.target.value) })
              }
            />
          </label>
          <label className="form-field">
            <span>Jumlah siklus untuk simulasi bulanan</span>
            <input
              type="number"
              min="1"
              max="366"
              step="1"
              inputMode="numeric"
              value={data.cycles}
              onChange={(e) =>
                change({ ...data, cycles: Number(e.target.value) })
              }
            />
          </label>
        </div>
        <label className="checkbox-field estimate-assumption">
          <input
            type="checkbox"
            checked={data.assumeAllSold}
            onChange={(e) =>
              change({ ...data, assumeAllSold: e.target.checked })
            }
          />
          <span>
            Asumsi simulasi: semua hasil produksi terjual pada harga di atas.
          </span>
        </label>
        <div className="summary-grid estimate-summary">
          <div className="summary-card">
            <small>Biaya produksi simulasi / siklus</small>
            <strong>{money(result?.cost)}</strong>
          </div>
          <div className="summary-card">
            <small>Surplus simulasi / siklus</small>
            <strong>{money(result?.surplus)}</strong>
          </div>
          <div className="summary-card">
            <small>Surplus simulasi · {data.cycles} siklus identik</small>
            <strong>{money(result?.projected)}</strong>
          </div>
        </div>
        <p className="inline-note">
          Surplus simulasi bukan laba aktual atau uang kas yang diterima. Laba
          aktual memakai barang terjual, HPP lot, retur/rusak, dan beban
          tercatat. Bulan dengan jumlah siklus atau hasil penjualan berbeda akan
          menghasilkan angka berbeda.
        </p>
      </section>
      {error && (
        <div role="alert" className="alert alert-danger">
          {error}
        </div>
      )}
      {message && (
        <div role="status" className="alert alert-info">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}
      <div className="section-actions">
        <Button onClick={save} disabled={busy}>
          <Save size={16} />
          {busy ? "Menyimpan…" : "Simpan template"}
        </Button>
        {purchaseState && (
          <TemplatePurchaseButton
            state={purchaseState}
            template={data}
            label="Gunakan untuk pembelian"
          />
        )}
        <Link className="button button-secondary" href="/production">
          Buka produksi aktual →
        </Link>
        <Link className="button button-secondary" href="/daily-book">
          Lihat buku toko →
        </Link>
      </div>
    </div>
  );
}
