import Link from "next/link";
import type { State } from "@/lib/domain/types";
import type { ReportFilter } from "./service";
import { businessDayReport } from "./business-day-report";
import { rupiah, dateLabel } from "@/lib/formatting";
import { DataTable, type TableRow } from "@/components/data/data-table";
import { StatusBadge } from "@/components/ui/status-badge";

export function BusinessDayPage({
  state: s,
  filter,
  query,
}: {
  state: State;
  filter: ReportFilter;
  query: Record<string, string | undefined>;
}) {
  const r = businessDayReport(s, filter),
    section = query.section ?? "summary";
  const amount = (n: number | null) =>
    n === null ? "Belum lengkap" : rupiah(n);
  const href = (date: string) =>
    `/reports?view=daily&section=receipts&from=${date}&to=${date}`;
  let columns: string[], rows: TableRow[], title: string;
  if (section === "receipts") {
    title = "Setoran untuk pengiriman";
    columns = [
      "Tanggal pengiriman",
      "Uang diterima",
      "Lapak / pelanggan",
      "Setoran terkait",
      "Sumber",
    ];
    rows = r.days.flatMap((d) =>
      d.payments.map((p) => {
        const name =
          s.outlets.find((o) => o.id === p.outletId)?.name ??
          "Lapak / pelanggan";
        return {
          id: p.id,
          search: `${name} ${d.date} ${p.date}`,
          cells: [
            dateLabel(d.date),
            dateLabel(p.date),
            name,
            rupiah(p.amount),
            <Link
              key="source"
              className="table-action"
              href={`/records/${p.source}`}
            >
              Lihat setoran →
            </Link>,
          ],
          mobile: (
            <div className="recurring-report-mobile">
              <div className="report-mobile-heading">
                <strong>{name}</strong>
                <strong>{rupiah(p.amount)}</strong>
              </div>
              <p>
                Kiriman {dateLabel(d.date)} · diterima {dateLabel(p.date)}
              </p>
              <Link className="text-link" href={`/records/${p.source}`}>
                Lihat setoran →
              </Link>
            </div>
          ),
        };
      }),
    );
  } else if (section === "cash") {
    title = "Pengeluaran harian";
    columns = [
      "Tanggal",
      "Belanja bahan dicatat",
      "Uang keluar bahan",
      "Pembayaran utang",
      "Kas masuk aktual",
      "Kas keluar aktual",
      "Rincian",
    ];
    rows = r.days.map((d) => ({
      id: d.date,
      search: d.date,
      cells: [
        dateLabel(d.date),
        rupiah(d.purchasesToday),
        rupiah(d.materialCashPaid),
        rupiah(d.debtPaid),
        rupiah(d.incoming),
        rupiah(d.outgoing),
        <Link
          key="source"
          className="table-action"
          href={`/finance/transactions?from=${d.date}&to=${d.date}`}
        >
          Lihat transaksi →
        </Link>,
      ],
      mobile: (
        <div className="recurring-report-mobile">
          <div className="report-mobile-heading">
            <strong>{dateLabel(d.date)}</strong>
            <strong>{rupiah(d.outgoing)}</strong>
          </div>
          <dl>
            <div>
              <dt>Belanja bahan dicatat</dt>
              <dd>{rupiah(d.purchasesToday)}</dd>
            </div>
            <div>
              <dt>Uang keluar bahan</dt>
              <dd>{rupiah(d.materialCashPaid)}</dd>
            </div>
            <div>
              <dt>Pembayaran utang</dt>
              <dd>{rupiah(d.debtPaid)}</dd>
            </div>
            <div>
              <dt>Kas masuk aktual</dt>
              <dd>{rupiah(d.incoming)}</dd>
            </div>
          </dl>
          <Link
            className="text-link"
            href={`/finance/transactions?from=${d.date}&to=${d.date}`}
          >
            Lihat transaksi →
          </Link>
        </div>
      ),
    }));
  } else {
    title = "Omzet & laba per hari";
    columns = [
      "Tanggal kiriman",
      "Omzet",
      "Setoran terkait",
      "Bahan hari sebelumnya",
      "Operasional",
      "Laba harian",
      "Status",
      "Rincian",
    ];
    rows = r.days.map((d) => ({
      id: d.date,
      search: `${d.date} ${d.status}`,
      cells: [
        dateLabel(d.date),
        rupiah(d.revenue),
        <span key="receipt">
          {rupiah(d.received)}
          {d.deducted > 0 && (
            <small className="cell-sub">Potongan {rupiah(d.deducted)}</small>
          )}
        </span>,
        <span key="materials">
          {d.materialCostKnown ? rupiah(d.materialCost) : "Belum tercatat"}
          <small className="cell-sub">
            Belanja {dateLabel(d.materialDate)}
          </small>
        </span>,
        rupiah(d.operatingCost),
        amount(d.profit),
        <StatusBadge key="status" tone={d.provisional ? "warning" : "neutral"}>
          {d.status}
        </StatusBadge>,
        <Link key="source" className="table-action" href={href(d.date)}>
          Lihat setoran →
        </Link>,
      ],
      mobile: (
        <div className="recurring-report-mobile">
          <div className="report-mobile-heading">
            <strong>{dateLabel(d.date)}</strong>
            <StatusBadge tone={d.provisional ? "warning" : "neutral"}>
              {d.status}
            </StatusBadge>
          </div>
          <dl>
            <div>
              <dt>Omzet</dt>
              <dd>{rupiah(d.revenue)}</dd>
            </div>
            <div>
              <dt>Setoran terkait</dt>
              <dd>{rupiah(d.received)}</dd>
            </div>
            {d.deducted > 0 && (
              <div>
                <dt>Potongan setoran</dt>
                <dd>{rupiah(d.deducted)}</dd>
              </div>
            )}
            <div>
              <dt>Bahan {dateLabel(d.materialDate)}</dt>
              <dd>
                {d.materialCostKnown
                  ? rupiah(d.materialCost)
                  : "Belum tercatat"}
              </dd>
            </div>
            <div>
              <dt>Operasional</dt>
              <dd>{rupiah(d.operatingCost)}</dd>
            </div>
            <div>
              <dt>Laba harian</dt>
              <dd>{amount(d.profit)}</dd>
            </div>
            <div>
              <dt>Pembayaran utang terpisah</dt>
              <dd>{rupiah(d.debtPaid)}</dd>
            </div>
          </dl>
          <Link className="text-link" href={href(d.date)}>
            Lihat setoran →
          </Link>
        </div>
      ),
    }));
  }
  return (
    <div className="module-content business-day-report">
      <div className="summary-grid">
        {[
          ["Omzet kiriman", r.revenue],
          ["Setoran terkait kiriman", r.received],
          [r.provisional ? "Laba harian sementara" : "Laba harian", r.profit],
        ].map(([label, value]) => (
          <section className="summary-card" key={label}>
            <small>{label}</small>
            <strong>{amount(value as number | null)}</strong>
          </section>
        ))}
      </div>
      <p className="inline-note">
        Omzet mengikuti kiriman asal dan jumlah yang benar-benar terjual.
        Setoran yang diterima belakangan tetap menambah kiriman asal, tanpa
        mengubah tanggal kas masuk. Setoran dan piutang menggunakan catatan
        terbaru.
      </p>
      <p className="inline-note">
        Laba = omzet kiriman − belanja bahan hari sebelumnya − biaya operasional
        hari kiriman. Pembayaran utang ditampilkan terpisah. Saldo dan stok awal
        tidak dianggap belanja atau penghasilan.
      </p>
      {r.missingMaterialDays > 0 && (
        <div className="alert alert-info">
          Ada {r.missingMaterialDays} hari kiriman tanpa catatan belanja bahan
          hari sebelumnya. Laba hari tersebut belum dihitung; biaya stok awal
          tidak dianggap Rp0.
        </div>
      )}
      {r.unallocated > 0 && (
        <div className="alert alert-info">
          {rupiah(r.unallocated)} setoran dalam periode ini belum terhubung ke
          tagihan.{" "}
          <Link className="text-link" href="/settlements">
            Periksa setoran
          </Link>{" "}
          agar masuk ke kiriman yang tepat.
        </div>
      )}
      {r.otherPayments > 0 && (
        <p className="inline-note">
          Ada {rupiah(r.otherPayments)} pembayaran tanggungan lain yang belum
          termasuk biaya operasional. Angka laba tetap sementara; pembayaran
          utang dipisahkan.
        </p>
      )}
      <DataTable
        title={title}
        path="/reports"
        query={{
          ...query,
          view: "daily",
          section,
          from: filter.from,
          to: filter.to,
        }}
        columns={columns}
        rows={rows}
        empty="Belum ada setoran yang terhubung pada pengiriman periode ini."
      />
    </div>
  );
}
