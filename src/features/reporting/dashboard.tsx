import Link from "next/link";
import {
  Wallet,
  TrendingUp,
  PiggyBank,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  ClipboardCheck,
  ChevronRight,
  CalendarClock,
  CircleAlert,
  Store,
  ArrowRight,
} from "lucide-react";
import type { State, Role } from "@/lib/domain/types";
import {
  savingsTotal,
  debtBalance,
  outletDue,
  remainingQty,
  deliveryStatus,
  sum,
  protectedTotal,
  priority,
  receiptNet,
} from "@/lib/domain/finance";
import { rupiah, dateLabel, today } from "@/lib/formatting";
import { report, type ReportFilter } from "./service";
import { businessDayReport } from "./business-day-report";
import { MetricCard } from "@/components/data/metric-card";
import { PageHeader } from "@/components/data/page-header";
import { DataTable } from "@/components/data/data-table";
import { FinanceChart } from "@/components/charts/finance-chart";
import { CommandButton } from "@/components/forms/command-form";
import { StatusBadge } from "@/components/ui/status-badge";
export function DateFilter({
  filter,
  path = "/",
  extra,
}: {
  filter: ReportFilter;
  path?: string;
  extra?: React.ReactNode;
}) {
  return (
    <form action={path} className="date-filter">
      <label>
        <span>Mulai</span>
        <input
          aria-label="Tanggal mulai"
          key={filter.from}
          type="date"
          name="from"
          defaultValue={filter.from}
          required
        />
      </label>
      <span className="date-separator">–</span>
      <label>
        <span>Sampai</span>
        <input
          aria-label="Tanggal akhir"
          key={filter.to}
          type="date"
          name="to"
          defaultValue={filter.to}
          required
        />
      </label>
      {extra}
      <button className="button button-secondary" type="submit">
        Terapkan
      </button>
    </form>
  );
}
export function Dashboard({
  state: s,
  filter,
  role,
  actualCash,
}: {
  state: State;
  filter: ReportFilter;
  role: Role;
  actualCash: number;
}) {
  const r = report(s, filter),
    daily = role === "owner" ? businessDayReport(s, filter) : undefined,
    p = priority(s, today()),
    pending = s.deliveries.filter((d) =>
      d.lines.some((l) => remainingQty(l) > 0),
    );
  const recent = [...s.ledger]
    .filter((e) => e.category !== "transfer" || e.amount < 0)
    .slice(-5)
    .reverse();
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Pantau keuangan dan selesaikan operasional hari ini."
      >
        <Link className="button button-secondary" href="/daily-book">
          Buku toko
        </Link>
        <CommandButton kind="cash" state={s} label="Catat transaksi" />
      </PageHeader>
      <div className="dashboard-toolbar">
        <div className="period-label">
          <span className="live-dot" />
          Ringkasan usaha <span className="muted">/</span>{" "}
          <strong>
            {dateLabel(filter.from)} – {dateLabel(filter.to)}
          </strong>
        </div>
        <DateFilter filter={filter} />
      </div>
      <div className="metric-grid">
        <MetricCard
          label="Kas aktual"
          value={rupiah(actualCash)}
          caption="Saat ini · termasuk tabungan"
          icon={<Wallet size={19} />}
          href="/finance/transactions"
          tone="metric-featured"
        />
        <MetricCard
          label={
            daily
              ? daily.provisional
                ? "Laba harian sementara"
                : "Laba harian"
              : r.hasUncosted
                ? "Arus kas bersih"
                : "Laba periode"
          }
          value={
            daily
              ? daily.profit === null
                ? "Belum lengkap"
                : rupiah(daily.profit)
              : rupiah(r.hasUncosted ? r.cashSurplus : r.profit)
          }
          caption={
            daily
              ? daily.missingMaterialDays > 0
                ? `${daily.missingMaterialDays} hari belum memiliki catatan belanja bahan sebelumnya`
                : "Omzet kiriman − bahan kemarin − operasional hari kiriman"
              : r.hasUncosted
                ? "Uang masuk dikurangi uang keluar"
                : r.provisional
                  ? `Provisional · ${r.pending.length} kiriman terbuka${r.unclassifiedPayments.length ? ` · ${r.unclassifiedPayments.length} pembayaran perlu klasifikasi` : ""}`
                  : "Laba internal periode terpilih"
          }
          icon={<TrendingUp size={19} />}
          href={
            daily
              ? `/reports?view=daily&from=${filter.from}&to=${filter.to}`
              : r.hasUncosted
                ? "/reports?view=cash"
                : "/reports"
          }
        />
        <MetricCard
          label="Tabungan"
          value={role === "owner" ? rupiah(savingsTotal(s)) : "Akses pemilik"}
          caption="Bagian dari total kas usaha"
          icon={<PiggyBank size={19} />}
          href={role === "owner" ? "/finance/savings" : "/finance/transactions"}
        />
        <MetricCard
          label="Sisa utang"
          value={
            role === "owner"
              ? rupiah(sum(s.debts.map(debtBalance)))
              : "Akses pemilik"
          }
          caption={
            s.debts.some(
              (d) => d.balanceKnown === false && d.status !== "settled",
            )
              ? `${s.debts.filter((d) => d.balanceKnown === false && d.status !== "settled").length} saldo belum diisi · total yang diketahui`
              : "Pokok + bunga / biaya terutang"
          }
          icon={<Landmark size={19} />}
          href={role === "owner" ? "/finance/debts" : "/finance/transactions"}
        />
      </div>
      <div className="dashboard-main">
        <FinanceChart
          data={daily?.chart ?? r.chart}
          revenue={daily?.revenue ?? r.revenue}
          profit={daily ? (daily.profit ?? 0) : r.profit}
          provisional={daily?.provisional ?? r.provisional}
          profitKnown={daily?.profitKnown ?? !r.hasUncosted}
          businessDays={Boolean(daily)}
          reportHref={
            daily
              ? `/reports?view=daily&from=${filter.from}&to=${filter.to}`
              : `/reports?view=sales&from=${filter.from}&to=${filter.to}`
          }
        />
        <section className="panel task-panel">
          <div className="panel-header">
            <div className="title-with-count">
              <h2>Perlu ditindaklanjuti</h2>
              <span className="count-badge">
                {pending.length + p.rows.filter((r) => r.minimum > 0).length}
              </span>
            </div>
          </div>
          <div className="task-list">
            {pending.slice(0, 3).map((d) => (
              <div className="task-item" key={d.id}>
                <div className="task-icon amber">
                  <ClipboardCheck size={18} />
                </div>
                <div>
                  <strong>
                    {s.outlets.find((o) => o.id === d.outletId)?.name}
                  </strong>
                  <p>Pengiriman {dateLabel(d.date)}</p>
                  <span className="task-meta">
                    {d.lines.filter((l) => remainingQty(l) > 0).length} item
                    belum direkonsiliasi
                  </span>
                  <CommandButton
                    kind="reconcile"
                    state={s}
                    initial={{ deliveryId: d.id, salesDate: d.date }}
                    label="Rekonsiliasi"
                    variant="ghost"
                    small
                  />
                </div>
              </div>
            ))}
            {p.rows
              .filter((d) => d.minimum > 0)
              .slice(0, 2)
              .map((d) => (
                <Link
                  className="task-item"
                  href={`/finance/debts/${d.id}`}
                  key={d.id}
                >
                  <div className="task-icon rose">
                    <CalendarClock size={18} />
                  </div>
                  <div>
                    <strong>{d.creditor}</strong>
                    <p>Minimum {rupiah(d.minimum)}</p>
                    <span className="task-meta">{dateLabel(d.dueDate)}</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              ))}
            {!pending.length && !p.rows.length && (
              <div className="empty-state">Tidak ada tugas tertunda.</div>
            )}
          </div>
          <Link className="panel-link" href="/settlements">
            Lihat semua rekonsiliasi <ArrowRight size={15} />
          </Link>
        </section>
      </div>
      <div className="cash-strip">
        <div>
          <span className="small-icon lime-bg">
            <ArrowDownLeft size={16} />
          </span>
          <span>
            <small>Uang masuk periode</small>
            <strong>{rupiah(r.incoming)}</strong>
          </span>
        </div>
        <div>
          <span className="small-icon neutral-bg">
            <ArrowUpRight size={16} />
          </span>
          <span>
            <small>Uang keluar periode</small>
            <strong>{rupiah(r.outgoing)}</strong>
          </span>
        </div>
        <div>
          <span className="small-icon blue-bg">
            <Store size={16} />
          </span>
          <span>
            <small>Piutang lapak saat ini</small>
            <strong>{rupiah(r.receivable)}</strong>
          </span>
        </div>
        <div>
          <span className="small-icon neutral-bg">
            <Wallet size={16} />
          </span>
          <span>
            <small>
              {role === "owner"
                ? "Kas di luar dana terlindungi"
                : "Total kas usaha saat ini"}
            </small>
            <strong>
              {rupiah(
                role === "owner" ? actualCash - protectedTotal(s) : actualCash,
              )}
            </strong>
          </span>
        </div>
      </div>
      <DataTable
        title="Status lapak"
        columns={[
          "Lapak / toko",
          "Pengiriman",
          "Omzet periode",
          daily ? "Setoran untuk kiriman" : "Setoran periode",
          "Piutang saat ini",
          "Status",
          "Tindakan",
        ]}
        path="/outlets"
        searchable={false}
        rows={s.outlets
          .filter((o) => !o.name.startsWith("Pelanggan:"))
          .slice(0, 5)
          .map((o) => {
            const ds = s.deliveries.filter((d) => d.outletId === o.id),
              open = ds.filter((d) => deliveryStatus(d) !== "Selesai"),
              sold = sum(
                (daily ? daily.days.flatMap((d) => d.sales) : r.sales)
                  .filter((x) => x.outletId === o.id)
                  .map((x) => x.amount),
              ),
              received = daily
                ? sum(
                    daily.days
                      .flatMap((d) => d.payments)
                      .filter((p) => p.outletId === o.id)
                      .map((p) => p.amount),
                  )
                : sum(
                    s.receipts
                      .filter(
                        (x) =>
                          x.outletId === o.id &&
                          x.date >= filter.from &&
                          x.date <= filter.to,
                      )
                      .map((x) => receiptNet(s, x.id)),
                  );
            return {
              id: o.id,
              cells: [
                <Link
                  className="outlet-cell"
                  href={`/outlets/${o.id}`}
                  key="name"
                >
                  <span className="outlet-avatar">{o.name.slice(0, 1)}</span>
                  <span>
                    <strong>{o.name}</strong>
                    <small>{o.schedule || "Jadwal belum ditetapkan"}</small>
                  </span>
                </Link>,
                <span key="delivery">
                  {open.length} terbuka
                  <small className="cell-sub">{ds.length} pengiriman</small>
                </span>,
                <strong className="money" key="revenue">
                  {rupiah(sold)}
                </strong>,
                <span className="money" key="receipt">
                  {rupiah(received)}
                </span>,
                <span className="money" key="due">
                  {rupiah(outletDue(s, o.id))}
                </span>,
                <StatusBadge
                  key="status"
                  tone={
                    open.length
                      ? "warning"
                      : outletDue(s, o.id) > 0
                        ? "info"
                        : "success"
                  }
                >
                  {open.length
                    ? "Perlu rekonsiliasi"
                    : outletDue(s, o.id) > 0
                      ? "Belum lunas"
                      : "Selesai"}
                </StatusBadge>,
                <Link
                  key="action"
                  className="table-action"
                  href={`/outlets/${o.id}`}
                >
                  Rincian <ChevronRight size={14} />
                </Link>,
              ],
            };
          })}
      />
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="panel-header">
            <h2>Transaksi terbaru</h2>
            <Link href="/finance/transactions" className="text-link">
              Lihat semua <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="activity-list">
            {recent.map((e) => (
              <Link
                className="activity-row"
                key={e.id}
                href={`/records/${e.source}`}
              >
                <span
                  className={`activity-icon ${e.amount > 0 ? "positive" : ""}`}
                >
                  {e.amount > 0 ? (
                    <ArrowDownLeft size={17} />
                  ) : (
                    <ArrowUpRight size={17} />
                  )}
                </span>
                <span>
                  <strong>{e.description}</strong>
                  <small>
                    {dateLabel(e.date)} ·{" "}
                    {s.accounts.find((a) => a.id === e.accountId)?.name}
                  </small>
                </span>
                <strong className={e.amount > 0 ? "text-success" : ""}>
                  {e.amount > 0 ? "+" : "−"}
                  {rupiah(Math.abs(e.amount))}
                </strong>
              </Link>
            ))}
            {!recent.length && (
              <div className="empty-state">Belum ada transaksi kas.</div>
            )}
          </div>
        </section>
      </div>
      <div className="report-footnote">
        <CircleAlert size={14} />
        <span>
          {daily
            ? daily.provisional
              ? "Laba harian sementara: pengiriman belum lengkap, bahan belum tercatat, atau pembayaran lain belum termasuk biaya operasional."
              : "Laba harian mengikuti omzet kiriman, belanja bahan hari sebelumnya, dan biaya operasional tercatat. Pembayaran utang terpisah."
            : r.provisional
              ? "Laba provisional: pengiriman terbuka, biaya estimasi, atau klasifikasi pembayaran tanggungan masih memerlukan verifikasi."
              : "Laba internal berdasarkan transaksi terverifikasi; perlu validasi pemilik sebelum menjadi laporan resmi."}{" "}
          Saldo kas menunjukkan posisi saat ini.
        </span>
      </div>
    </>
  );
}
