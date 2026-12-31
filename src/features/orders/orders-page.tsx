import Link from "next/link";
import type { CustomerOrder, State } from "@/lib/domain/types";
import { dateLabel, today, rupiah } from "@/lib/formatting";
import { PageHeader } from "@/components/data/page-header";
import { DataTable } from "@/components/data/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { ActionMenu } from "@/components/ui/action-menu";
import { CommandButton } from "@/components/forms/command-form";
import { OrderButton } from "./order-editor";
import {
  orderProgress,
  prepareOrderFulfillment,
  orderStockReady,
  orderPaymentSummary,
  orderSales,
} from "./service";
import { holidayOn } from "@/features/holidays/service";
export function DistributionTabs({ orders = false }: { orders?: boolean }) {
  return (
    <nav className="module-tabs" aria-label="Tampilan distribusi">
      <Link href="/distribution" aria-current={!orders ? "page" : undefined}>
        Pengiriman
      </Link>
      <Link
        href="/distribution?tab=orders"
        aria-current={orders ? "page" : undefined}
      >
        Pesanan
      </Link>
    </nav>
  );
}
const recipient = (s: State, o: CustomerOrder) =>
  o.kind === "direct"
    ? o.customer
    : (s.outlets.find((x) => x.id === o.outletId)?.name ?? "Lapak");
function PaymentStatus({
  payment: p,
}: {
  payment: ReturnType<typeof orderPaymentSummary>;
}) {
  return (
    <div className="order-payment-status">
      <StatusBadge tone={p.tone}>{p.status}</StatusBadge>
      {p.total > 0 && (
        <small className="cell-sub">
          Terbayar {rupiah(p.cash + p.offsets)} dari {rupiah(p.total)}
          {p.offsets > 0 ? ` · termasuk potongan ${rupiah(p.offsets)}` : ""}
        </small>
      )}
    </div>
  );
}
function OrderActions({
  state: s,
  order: o,
}: {
  state: State;
  order: CustomerOrder;
}) {
  const progress = orderProgress(s, o),
    lines = prepareOrderFulfillment(s, o, today());
  const firm = o.fulfillment === "sale",
    ready = lines.length > 0 && (!firm || orderStockReady(s, o, lines));
  const payment = orderPaymentSummary(s, o),
    sales = orderSales(s, o);
  return (
    <div className="row-actions">
      {o.status === "open" &&
        progress.remaining > 0 &&
        (ready ? (
          <CommandButton
            state={s}
            kind={
              firm
                ? "directSale"
                : o.kind === "outlet"
                  ? "delivery"
                  : "directSale"
            }
            label={
              firm
                ? "Serahkan pesanan"
                : o.kind === "outlet"
                  ? "Kirim"
                  : "Serahkan"
            }
            initial={{
              orderId: o.id,
              outletId: o.outletId,
              customer: o.customer,
              lines,
              note: o.note,
              ...(firm
                ? {
                    amountReceived: lines.reduce(
                      (n, l) => n + l.qty * l.price,
                      0,
                    ),
                  }
                : {}),
            }}
          />
        ) : (
          <Link className="text-link" href="/production">
            Siapkan stok
          </Link>
        ))}
      {progress.remaining === 0 && payment.outstanding > 0 && sales[0] && (
        <CommandButton
          state={s}
          kind="receipt"
          label="Catat pembayaran"
          initial={{
            orderId: o.id,
            outletId: sales[0].outletId,
            amount: payment.outstanding,
            note: `Pembayaran pesanan ${recipient(s, o)} #${o.id.slice(0, 8)}`,
          }}
        />
      )}
      <Link className="text-link" href={`/records/${o.id}`}>
        Rincian
      </Link>
      {o.status === "open" && progress.remaining > 0 && (
        <ActionMenu label={`Pengaturan pesanan ${recipient(s, o)}`}>
          {progress.fulfilled === 0 && (
            <OrderButton state={s} initial={o} label="Ubah" variant="ghost" />
          )}
          <CommandButton
            state={s}
            kind="orderCancel"
            label={firm ? "Batalkan pesanan" : "Batalkan sisa"}
            initial={{ orderId: o.id }}
            variant="ghost"
          />
        </ActionMenu>
      )}
    </div>
  );
}
export function OrdersPage({
  state: s,
  query,
}: {
  state: State;
  query: Record<string, string | undefined>;
}) {
  const ready = Array.isArray(s.orders),
    orders = (s.orders ?? []).toSorted((a, b) =>
      a.dueDate.localeCompare(b.dueDate),
    ),
    status = query.status ?? "active";
  const filtered = orders.filter(
    (o) =>
      status === "all" ||
      (status === "active"
        ? o.status === "open" && orderProgress(s, o).remaining > 0
        : orderProgress(s, o).status === status),
  );
  return (
    <>
      <PageHeader
        title="Pesanan tambahan"
        description="Pesanan lapak dan pelanggan, dari rencana hingga barang diserahkan."
      >
        {ready && <OrderButton state={s} variant="default" />}
      </PageHeader>
      <div className="module-content">
        <DistributionTabs orders />
        {!ready ? (
          <div className="alert alert-warning">
            Jalankan migrasi pesanan dan hari libur sebelum memakai fitur ini.
          </div>
        ) : (
          <>
            <form action="/distribution" className="date-filter">
              <input type="hidden" name="tab" value="orders" />
              <label>
                <span>Status pesanan</span>
                <select name="status" defaultValue={status}>
                  <option value="active">Belum selesai</option>
                  <option value="all">Semua</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Dibatalkan">Dibatalkan</option>
                </select>
              </label>
              <button className="button button-secondary" type="submit">
                Tampilkan
              </button>
            </form>
            <DataTable
              title="Daftar pesanan"
              path="/distribution"
              query={{ ...query, tab: "orders" }}
              empty="Belum ada pesanan pada pilihan ini."
              columns={[
                "Pemesan",
                "Rencana kirim",
                "Produk pesanan",
                "Penyerahan",
                "Pembayaran",
                "Tindakan",
              ]}
              rows={filtered.map((o) => {
                const p = orderProgress(s, o),
                  payment = orderPaymentSummary(s, o),
                  name = recipient(s, o),
                  holiday = holidayOn(s, o.dueDate),
                  details = (
                    <div className="order-item-summary">
                      {p.lines.map((l) => (
                        <span key={l.productId}>
                          {s.products.find((x) => x.id === l.productId)?.name}:{" "}
                          {l.qty} dipesan · {l.fulfilled} diserahkan
                          {o.fulfillment !== "sale" && l.remaining > 0
                            ? ` · belum diserahkan ${l.remaining}`
                            : ""}
                        </span>
                      ))}
                    </div>
                  ),
                  badge = (
                    <StatusBadge
                      tone={
                        p.status === "Selesai"
                          ? "success"
                          : p.status === "Dibatalkan"
                            ? "neutral"
                            : "warning"
                      }
                    >
                      {p.status}
                    </StatusBadge>
                  );
                return {
                  id: o.id,
                  search: `${name} ${o.note} ${o.lines.map((l) => s.products.find((x) => x.id === l.productId)?.name).join(" ")}`,
                  cells: [
                    <span key="name">
                      {name}
                      <small className="cell-sub">
                        {o.kind === "outlet"
                          ? o.fulfillment === "sale"
                            ? "Pesanan pasti · lapak"
                            : "Lapak / konsinyasi"
                          : "Pelanggan langsung"}
                      </small>
                    </span>,
                    <span key="date">
                      {dateLabel(o.dueDate)}
                      {holiday && (
                        <small className="cell-sub">
                          Hari libur · periksa rencana kirim
                        </small>
                      )}
                    </span>,
                    details,
                    badge,
                    <PaymentStatus key="payment" payment={payment} />,
                    <OrderActions key="actions" state={s} order={o} />,
                  ],
                  mobile: (
                    <article className="order-mobile">
                      <div>
                        <strong>{name}</strong>
                        {badge}
                      </div>
                      <p>
                        Rencana kirim {dateLabel(o.dueDate)}
                        {holiday ? " · Hari libur" : ""}
                      </p>
                      {details}
                      <PaymentStatus payment={payment} />
                      <OrderActions state={s} order={o} />
                    </article>
                  ),
                };
              })}
            />
            <p className="inline-note">
              Selesai berarti seluruh barang sudah diserahkan. Lihat kolom
              pembayaran untuk status lunas. Uang masuk hanya sebesar pembayaran
              yang dicatat; sisanya menjadi piutang.
            </p>
          </>
        )}
      </div>
    </>
  );
}
export function OrderDetail({
  state: s,
  order: o,
}: {
  state: State;
  order: CustomerOrder;
}) {
  const p = orderProgress(s, o),
    payment = orderPaymentSummary(s, o);
  return (
    <>
      <PageHeader
        title={`Pesanan ${recipient(s, o)}`}
        description={`${p.status} · rencana kirim ${dateLabel(o.dueDate)}`}
      >
        <OrderActions state={s} order={o} />
      </PageHeader>
      <div className="module-content">
        <Link className="text-link" href="/distribution?tab=orders">
          ← Kembali ke pesanan
        </Link>
        <section className="panel detail-panel">
          <h2>Pembayaran pesanan</h2>
          <PaymentStatus payment={payment} />
          <p>
            Tagihan {rupiah(payment.total)} · sisa piutang{" "}
            {rupiah(payment.outstanding)}.
          </p>
          <p className="subtle">
            Status penyerahan barang dan pembayaran dicatat terpisah. Saat
            menyerahkan pesanan, isi nominal uang yang benar-benar diterima dan
            akun penerimanya.
          </p>
        </section>
        <section className="panel detail-panel">
          <h2>Produk dipesan</h2>
          {p.lines.map((l) => (
            <p key={l.productId}>
              <strong>
                {s.products.find((x) => x.id === l.productId)?.name}
              </strong>{" "}
              · {l.qty} dipesan × {rupiah(l.price)} · {l.fulfilled} diserahkan
              {o.fulfillment !== "sale"
                ? ` · belum diserahkan ${l.remaining}`
                : ""}
            </p>
          ))}
          {o.note && <p>{o.note}</p>}
          {o.cancelReason && <p>Alasan pembatalan: {o.cancelReason}</p>}
        </section>
        <section className="panel detail-panel">
          <h2>Riwayat penyerahan</h2>
          {s.deliveries
            .filter((d) => d.orderId === o.id)
            .map((d) => (
              <p key={d.id}>
                <Link className="text-link" href={`/records/${d.id}`}>
                  Pengiriman {dateLabel(d.date)} →
                </Link>
              </p>
            ))}
          {[
            ...new Set(
              s.sales
                .filter((sale) => sale.orderId === o.id)
                .map((sale) => sale.source),
            ),
          ].map((id) => (
            <p key={id}>
              <Link className="text-link" href={`/records/${id}`}>
                Penjualan langsung →
              </Link>
            </p>
          ))}
          {p.fulfilled === 0 && (
            <p>Belum ada barang diserahkan. Stok belum berkurang.</p>
          )}
        </section>
      </div>
    </>
  );
}
