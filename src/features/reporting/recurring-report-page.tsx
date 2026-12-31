import Link from "next/link";
import type { State } from "@/lib/domain/types";
import type { ReportFilter } from "./service";
import { recurringReport } from "./recurring-report";
import { DataTable, type TableRow } from "@/components/data/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { dateLabel, rupiah } from "@/lib/formatting";

export function RecurringReport({
  state: s,
  filter,
  query,
}: {
  state: State;
  filter: ReportFilter;
  query: Record<string, string | undefined>;
}) {
  const r = recurringReport(s, filter),
    schedule = query.section === "schedule";
  const link = (source: string) => (
    <Link className="table-action" href={`/records/${source}`}>
      Lihat rincian →
    </Link>
  );
  const scheduleStatus = (status: string) => (
    <StatusBadge
      tone={
        status === "Terbayar"
          ? "success"
          : status === "Terjadwal"
            ? "info"
            : [
                  "Belum dibayar",
                  "Terbayar sebagian",
                  "Perlu kehadiran",
                ].includes(status)
              ? "warning"
              : "neutral"
      }
    >
      {status}
    </StatusBadge>
  );
  const rows: TableRow[] = schedule
    ? r.schedule.map((row) => ({
        id: row.id,
        search: row.search,
        cells: [
          dateLabel(row.date),
          row.name,
          rupiah(row.amount),
          rupiah(row.paid),
          rupiah(row.remaining),
          scheduleStatus(row.status),
          <Link
            key="source"
            className="table-action"
            href={`/finance/recurring?date=${row.date}`}
          >
            Buka tanggungan →
          </Link>,
        ],
        mobile: (
          <div className="recurring-report-mobile">
            <div className="report-mobile-heading">
              <strong>{row.name}</strong>
              {scheduleStatus(row.status)}
            </div>
            <p>
              {dateLabel(row.date)} · {row.method}
            </p>
            <dl>
              <div>
                <dt>Terjadwal</dt>
                <dd>{rupiah(row.amount)}</dd>
              </div>
              <div>
                <dt>Terbayar</dt>
                <dd>{rupiah(row.paid)}</dd>
              </div>
              <div>
                <dt>Sisa</dt>
                <dd>{rupiah(row.remaining)}</dd>
              </div>
            </dl>
            <Link
              className="text-link"
              href={`/finance/recurring?date=${row.date}`}
            >
              Buka tanggungan →
            </Link>
          </div>
        ),
      }))
    : r.payments.map((p) => ({
        id: p.id,
        search: p.search,
        cells: [
          dateLabel(p.date),
          p.name,
          dateLabel(p.chargeDate),
          rupiah(p.amount),
          p.methodLabel,
          p.funding,
          link(p.source),
        ],
        mobile: (
          <div className="recurring-report-mobile">
            <div className="report-mobile-heading">
              <strong>{p.name}</strong>
              <strong>{rupiah(p.amount)}</strong>
            </div>
            <p>
              Dibayar {dateLabel(p.date)} · untuk {dateLabel(p.chargeDate)}
            </p>
            <p>
              {p.methodLabel} · {p.funding}
            </p>
            {link(p.source)}
          </div>
        ),
      }));
  const totals = schedule
    ? ([
        ["Terjadwal", r.scheduled],
        ["Terbayar untuk jadwal", r.paidForSchedule],
        ["Sisa jadwal", r.remaining],
      ] as const)
    : ([
        ["Pembayaran tunai", r.cashPaid],
        ["Potongan setoran", r.offsetPaid],
        ["Total pembayaran", r.totalPaid],
      ] as const);
  return (
    <div className="module-content recurring-report">
      <div className="summary-grid">
        {totals.map(([label, value]) => (
          <section className="summary-card" key={label}>
            <small>{label}</small>
            <strong>{rupiah(value)}</strong>
          </section>
        ))}
      </div>
      <p className="inline-note">
        {schedule
          ? `Jadwal mengikuti ketetapan saat ini dan catatan kewajiban yang tersimpan. Terbayar dan sisa dihitung sampai ${dateLabel(filter.to)}, termasuk pembayaran di luar awal periode. Jadwal belum berarti uang sudah keluar.`
          : "Pembayaran ditampilkan berdasarkan tanggal bayar, termasuk pembayaran tunggakan. Potongan Mama Titik tercatat sekali sebagai potongan setoran, tanpa kas keluar tambahan."}
      </p>
      {schedule && (r.incomplete > 0 || r.attendanceUnknown > 0) && (
        <p className="alert alert-info">
          {r.incomplete > 0
            ? `${r.incomplete} tanggungan belum memiliki jadwal lengkap. `
            : ""}
          {r.attendanceUnknown > 0
            ? `${r.attendanceUnknown} hari bayaran memerlukan data kehadiran; nominalnya masih berupa rencana.`
            : ""}
        </p>
      )}
      <DataTable
        title={schedule ? "Jadwal tanggungan" : "Pembayaran tanggungan"}
        path="/reports"
        query={{
          ...query,
          from: filter.from,
          to: filter.to,
          view: "recurring",
          section: schedule ? "schedule" : "payments",
        }}
        columns={
          schedule
            ? [
                "Tanggal kewajiban",
                "Tanggungan",
                "Terjadwal",
                "Terbayar sampai akhir periode",
                "Sisa sampai akhir periode",
                "Status",
                "Rincian",
              ]
            : [
                "Tanggal bayar",
                "Tanggungan",
                "Untuk kewajiban",
                "Nominal",
                "Metode",
                "Sumber dana",
                "Rincian",
              ]
        }
        rows={rows}
        empty={
          schedule
            ? "Tidak ada jadwal tanggungan pada periode ini."
            : "Belum ada pembayaran tanggungan pada periode ini."
        }
      />
    </div>
  );
}
