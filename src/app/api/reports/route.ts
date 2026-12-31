import { NextResponse } from "next/server";
import { getActor, readState, publicState } from "@/lib/server/context";
import {
  applicableFilter,
  exportSearchText,
  parseFilter,
  report,
  toCsv,
  privateReport,
  reportView,
} from "@/features/reporting/service";
import { recurringReportCsv } from "@/features/reporting/recurring-report";
import { salesReportCsv } from "@/features/reporting/sales-report";
import { businessDayCsv } from "@/features/reporting/business-day-report";
import { today, addDays } from "@/lib/formatting";
import {
  dailyBook,
  dailyBookCsv,
} from "@/features/reporting/daily-book-service";
import { balance, saleDue } from "@/lib/domain/finance";
export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor)
    return NextResponse.json(
      { error: "Silakan masuk kembali." },
      { status: 401 },
    );
  try {
    const url = new URL(request.url),
      query = Object.fromEntries(url.searchParams),
      view = reportView(query.view, actor.role),
      f = applicableFilter(view, parseFilter(query, today()));
    if (actor.role !== "owner" && privateReport(view))
      return NextResponse.json(
        { error: "Akses khusus pemilik." },
        { status: 403 },
      );
    const s = publicState(await readState(actor), actor),
      r = report(s, f);
    if (view === "daily-book") {
      const book = dailyBook(s, {
          date: query.date ?? addDays(today(), -1),
          received: query.received ?? today(),
          outlet: query.outlet || undefined,
          q: query.q ?? "",
        }),
        csv = dailyBookCsv(book);
      return new Response(toCsv(csv.headers, csv.rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="azza-buku-toko-${book.filter.date}-setoran-${book.filter.received}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    let headers: string[] = [],
      rows: unknown[][] = [];
    if (view === "daily") {
      ({ headers, rows } = businessDayCsv(
        s,
        f,
        query.section ?? "summary",
        query.q,
      ));
    } else if (["profit", "sales"].includes(view)) {
      ({ headers, rows } = salesReportCsv(s, r.sales));
    } else if (view === "recurring") {
      ({ headers, rows } = recurringReportCsv(
        s,
        f,
        query.section ?? "payments",
        query.q,
      ));
    } else if (view === "cash") {
      headers = [
        "tanggal_kas",
        "keterangan",
        "akun",
        "kategori",
        "jumlah_rp",
        "sumber_id",
      ];
      rows = r.ledger.map((x) => [
        x.date,
        x.description,
        s.accounts.find((a) => a.id === x.accountId)?.name,
        x.category,
        x.amount,
        x.source,
      ]);
    } else if (view === "production") {
      headers = ["tanggal_produksi", "batch_id", "biaya_rp", "status"];
      rows = s.batches
        .filter(
          (b) =>
            b.date >= f.from &&
            b.date <= f.to &&
            (!f.productId ||
              s.lots.some(
                (l) => l.batchId === b.id && l.productId === f.productId,
              )),
        )
        .map((b) => [
          b.date,
          b.id,
          b.uncosted ? "" : b.totalCost,
          b.uncosted ? "jumlah_saja" : b.estimated ? "estimasi" : "aktual",
        ]);
    } else if (view === "returns") {
      headers = [
        "tanggal_rekonsiliasi",
        "lapak",
        "produk",
        "retur_layak",
        "rusak",
        "sumber_id",
      ];
      rows = s.reconciliations
        .filter((x) => x.date >= f.from && x.date <= f.to)
        .flatMap((x) => {
          const d = s.deliveries.find((d) => d.id === x.deliveryId);
          if (f.outletId && d?.outletId !== f.outletId) return [];
          return x.lines.flatMap((l) => {
            const dl = d?.lines.find((i) => i.id === l.lineId),
              lot = s.lots.find((lot) => lot.id === dl?.lotId);
            if (f.productId && lot?.productId !== f.productId) return [];
            return [
              [
                x.date,
                s.outlets.find((o) => o.id === d?.outletId)?.name,
                s.products.find((p) => p.id === lot?.productId)?.name,
                l.returned,
                l.damaged,
                x.id,
              ],
            ];
          });
        });
    } else if (view === "receivables") {
      headers = [
        "tanggal_tagihan",
        "lapak",
        "nilai_rp",
        "sisa_piutang_saat_ini_rp",
        "sumber_id",
      ];
      rows = s.sales
        .filter(
          (x) =>
            x.date >= f.from &&
            x.date <= f.to &&
            (!f.outletId || x.outletId === f.outletId) &&
            (!f.productId || x.productId === f.productId),
        )
        .map((x) => [
          x.date,
          s.outlets.find((o) => o.id === x.outletId)?.name,
          x.amount,
          saleDue(s, x.id),
          x.source,
        ]);
    } else if (view === "debts") {
      headers = [
        "kreditur",
        "sisa_pokok_saat_ini_rp",
        "bunga_biaya_saat_ini_rp",
        "jatuh_tempo",
        "sumber_id",
      ];
      rows = s.debts.map((d) => [
        d.creditor,
        d.principal,
        d.interest + d.fees,
        d.dueDate,
        d.id,
      ]);
    } else if (view === "savings") {
      headers = ["akun", "saldo_saat_ini_rp", "terlindungi"];
      rows = s.accounts
        .filter((a) => a.kind === "savings")
        .map((a) => [a.name, balance(s, a.id), a.protected]);
    } else
      return NextResponse.json(
        { error: "Jenis laporan tidak tersedia." },
        { status: 422 },
      );
    if (query.q && !["recurring", "daily"].includes(view)) {
      const q = query.q.toLowerCase();
      rows = rows.filter((row) =>
        exportSearchText(view, row).toLocaleLowerCase("id").includes(q),
      );
    }
    const exportName =
      view === "daily"
        ? `harian-${query.section === "receipts" ? "setoran" : query.section === "cash" ? "pengeluaran" : "ringkasan"}`
        : view === "recurring"
          ? `recurring-${query.section === "schedule" ? "jadwal" : "pembayaran"}`
          : view;
    return new Response(toCsv(headers, rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="azza-${exportName}-${f.from}-${f.to}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal membuat laporan.",
      },
      { status: 422 },
    );
  }
}
