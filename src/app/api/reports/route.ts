import { NextResponse } from "next/server";
import { getActor, readState, publicState } from "@/lib/server/context";
import {
  applicableFilter,
  exportSearchText,
  parseFilter,
  report,
  toCsv,
} from "@/features/reporting/service";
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
      view = query.view ?? "profit",
      f = applicableFilter(view, parseFilter(query, today()));
    if (actor.role !== "owner" && ["debts", "savings"].includes(view))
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
    if (["profit", "sales"].includes(view)) {
      headers = [
        "tanggal_penjualan",
        "lapak",
        "produk",
        "qty",
        "satuan",
        "omzet_rp",
        "hpp_rp",
        "status_biaya",
        "sumber_id",
      ];
      rows = r.sales.map((x) => [
        x.date,
        s.outlets.find((o) => o.id === x.outletId)?.name,
        s.products.find((p) => p.id === x.productId)?.name,
        x.qty,
        s.products.find((p) => p.id === x.productId)?.unit,
        x.amount,
        x.uncosted ? "" : x.cost,
        x.uncosted ? "tidak_dirinci" : x.estimated ? "estimasi" : "aktual",
        x.source,
      ]);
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
    if (query.q) {
      const q = query.q.toLowerCase();
      rows = rows.filter((row) =>
        exportSearchText(view, row).toLocaleLowerCase("id").includes(q),
      );
    }
    return new Response(toCsv(headers, rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="azza-${view}-${f.from}-${f.to}.csv"`,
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
