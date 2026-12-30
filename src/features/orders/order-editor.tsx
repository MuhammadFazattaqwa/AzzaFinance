"use client";
import { useState } from "react";
import type { CustomerOrder, State } from "@/lib/domain/types";
import { today, rupiah, dateLabel } from "@/lib/formatting";
import { sum } from "@/lib/domain/finance";
import {
  EditorButton,
  ReviewedEditor,
  useReviewedCommand,
} from "@/components/forms/reviewed-editor";
import { Button } from "@/components/ui/button";
export function OrderButton({
  state,
  initial,
  label = "Tambah pesanan",
  variant = "secondary",
}: {
  state: State;
  initial?: CustomerOrder;
  label?: string;
  variant?: "default" | "secondary" | "ghost";
}) {
  return (
    <EditorButton label={label} variant={variant}>
      {(close) => (
        <OrderEditor state={state} initial={initial} onClose={close} />
      )}
    </EditorButton>
  );
}
export function OrderEditor({
  state: s,
  initial,
  onClose,
}: {
  state: State;
  initial?: CustomerOrder;
  onClose: () => void;
}) {
  const [values, setValues] = useState({
    kind: initial?.kind ?? "outlet",
    outletId: initial?.outletId ?? s.outlets.find((o) => o.active)?.id ?? "",
    customer: initial?.customer ?? "",
    date: initial?.date ?? today(),
    dueDate: initial?.dueDate ?? today(),
    note: initial?.note ?? "",
  });
  const [lines, setLines] = useState(
    initial?.lines ?? [{ productId: "", qty: 1, price: 0 }],
  );
  const flow = useReviewedCommand();
  const change = (key: string, value: string) => {
    flow.edit();
    setValues((v) => ({ ...v, [key]: value }));
    if (key === "outletId" || key === "kind")
      setLines((ls) =>
        ls.map((l) => ({
          ...l,
          price: defaultPrice(
            l.productId,
            key === "outletId" ? value : values.outletId,
            key === "kind" ? value : values.kind,
          ),
        })),
      );
  };
  function defaultPrice(
    productId: string,
    outletId = values.outletId,
    kind = values.kind as string,
  ) {
    return (
      (kind === "outlet"
        ? s.outlets.find((o) => o.id === outletId)?.prices[productId]
        : undefined) ??
      s.products.find((p) => p.id === productId)?.price ??
      0
    );
  }
  const total = sum(lines.map((l) => l.qty * l.price)),
    name =
      values.kind === "outlet"
        ? s.outlets.find((o) => o.id === values.outletId)?.name
        : values.customer;
  return (
    <ReviewedEditor
      title={initial ? "Ubah pesanan" : "Tambah pesanan"}
      description="Pesanan pasti: seluruh barang terjual saat diserahkan. Mencatat pesanan belum mengubah stok atau uang."
      flow={flow}
      onClose={onClose}
      onSubmit={(e) =>
        flow.submit(e, {
          type: "order",
          ...values,
          ...(initial ? { id: initial.id } : {}),
          lines,
        })
      }
      summary={
        <dl className="payment-review">
          <div>
            <dt>Pemesan</dt>
            <dd>{name}</dd>
          </div>
          <div>
            <dt>Rencana kirim</dt>
            <dd>{dateLabel(values.dueDate)}</dd>
          </div>
          {lines.map((l, i) => (
            <div key={i}>
              <dt>
                {s.products.find((p) => p.id === l.productId)?.name} × {l.qty}
              </dt>
              <dd>{rupiah(l.qty * l.price)}</dd>
            </div>
          ))}
          <div>
            <dt>Nilai pesanan · belum menjadi omzet</dt>
            <dd>{rupiah(total)}</dd>
          </div>
        </dl>
      }
    >
      <div className="form-grid">
        <label className="form-field">
          <span>Pesanan untuk</span>
          <select
            value={values.kind}
            onChange={(e) => change("kind", e.target.value)}
          >
            <option value="outlet">Lapak / toko</option>
            <option value="direct" disabled={!s.directSales}>
              Pelanggan langsung
            </option>
          </select>
        </label>
        {values.kind === "outlet" ? (
          <label className="form-field">
            <span>Lapak pemesan</span>
            <select
              required
              value={values.outletId}
              onChange={(e) => change("outletId", e.target.value)}
            >
              <option value="">Pilih lapak</option>
              {s.outlets
                .filter((o) => o.active)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </select>
          </label>
        ) : (
          <label className="form-field">
            <span>Nama pelanggan</span>
            <input
              required
              maxLength={120}
              value={values.customer}
              onChange={(e) => change("customer", e.target.value)}
            />
          </label>
        )}
        <label className="form-field">
          <span>Tanggal pesanan</span>
          <input
            type="date"
            required
            max={today()}
            value={values.date}
            onChange={(e) => change("date", e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Rencana kirim</span>
          <input
            type="date"
            required
            min={values.date}
            value={values.dueDate}
            onChange={(e) => change("dueDate", e.target.value)}
          />
        </label>
      </div>
      <section className="order-lines">
        <div className="section-heading">
          <h3>Produk dipesan</h3>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              flow.edit();
              setLines((ls) => [...ls, { productId: "", qty: 1, price: 0 }]);
            }}
          >
            Tambah baris
          </Button>
        </div>
        {lines.map((line, index) => (
          <fieldset className="line-item" key={index}>
            <legend>Produk {index + 1}</legend>
            <div className="form-grid">
              <label className="form-field">
                <span>Produk</span>
                <select
                  required
                  value={line.productId}
                  onChange={(e) => {
                    flow.edit();
                    const id = e.target.value;
                    setLines((ls) =>
                      ls.map((l, i) =>
                        i === index
                          ? { ...l, productId: id, price: defaultPrice(id) }
                          : l,
                      ),
                    );
                  }}
                >
                  <option value="">Pilih produk</option>
                  {s.products
                    .filter((p) => p.active)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.unit}
                      </option>
                    ))}
                </select>
              </label>
              <label className="form-field">
                <span>Jumlah dipesan</span>
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  step={1}
                  required
                  value={line.qty || ""}
                  onChange={(e) => {
                    flow.edit();
                    setLines((ls) =>
                      ls.map((l, i) =>
                        i === index ? { ...l, qty: Number(e.target.value) } : l,
                      ),
                    );
                  }}
                />
              </label>
              <label className="form-field">
                <span>Harga per unit (Rp)</span>
                <input
                  type="number"
                  min={0}
                  max={1000000000000}
                  step={1}
                  required
                  value={line.price}
                  onChange={(e) => {
                    flow.edit();
                    setLines((ls) =>
                      ls.map((l, i) =>
                        i === index
                          ? { ...l, price: Number(e.target.value) }
                          : l,
                      ),
                    );
                  }}
                />
              </label>
            </div>
            {lines.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  flow.edit();
                  setLines((ls) => ls.filter((_, i) => i !== index));
                }}
              >
                Hapus baris
              </Button>
            )}
          </fieldset>
        ))}
      </section>
      <label className="form-field">
        <span>Catatan · opsional</span>
        <textarea
          maxLength={2000}
          value={values.note}
          onChange={(e) => change("note", e.target.value)}
        />
      </label>
      <p className="inline-note">
        Nilai pesanan {rupiah(total)}. Tidak menambah omzet atau kas dan belum
        mengambil stok.
      </p>
    </ReviewedEditor>
  );
}
