import type { State } from "@/lib/domain/types";
import type { ReportFilter } from "./service";
import { addDays } from "@/lib/formatting";
import { cashFlow, remainingQty, sum, receiptFree } from "@/lib/domain/finance";
import { z } from "zod";
import { cashCategory } from "@/lib/domain/cash-category";

const rangeSchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine(
    (f) =>
      f.from <= f.to &&
      (Date.parse(f.to) - Date.parse(f.from)) / 86400000 <= 366,
    "Pilih rentang tanggal yang valid, maksimal 366 hari.",
  );

// This management view groups confirmed sales and their payments by dispatch day.
// It never changes posting dates, ledger entries, or the original sale records.
export function businessDayReport(s: State, f: ReportFilter) {
  rangeSchema.parse(f);
  const deliveries = new Map(s.deliveries.map((d) => [d.id, d]));
  const reconciliationDays = new Map(
    s.reconciliations.map((r) => [
      r.id,
      deliveries.get(r.deliveryId)?.date ?? r.salesDate,
    ]),
  );
  const sales = s.sales
    .filter((x) => x.productId)
    .map((sale) => ({
      ...sale,
      businessDate: reconciliationDays.get(sale.source) ?? sale.date,
    }));
  const receipts = new Map(s.receipts.map((r) => [r.id, r]));
  const offsets = new Map(s.offsets.map((o) => [o.id, o]));
  const purchases = new Map(s.purchases.map((p) => [p.id, p]));
  const materialDebts = new Set(
    s.debts.filter((d) => purchases.has(d.source)).map((d) => d.id),
  );
  const debtPaymentIds = new Set(
    s.debtPayments.flatMap((p) =>
      p.recurringPaymentId ? [p.recurringPaymentId] : [],
    ),
  );
  const days = [];
  const effectiveLedger = s.ledger.map((e) => ({
    ...e,
    category: cashCategory(s, e),
  }));
  for (let date = f.from; date <= f.to; date = addDays(date, 1)) {
    const materialDate = addDays(date, -1);
    const daySales = sales.filter((x) => x.businessDate === date);
    const ids = new Set(daySales.map((x) => x.id));
    const dayDeliveries = s.deliveries.filter((d) => d.date === date);
    const dayPurchases = s.purchases.filter((p) => p.date === materialDate);
    const ledger = effectiveLedger.filter(
      (e) => e.date === date && !["opening", "transfer"].includes(e.category),
    );
    const recurring = s.recurringPayments.filter((p) => p.date === date);
    const debtPayments = s.debtPayments.filter((p) => p.date === date);
    const supplierPaymentSources = new Set(
      debtPayments
        .filter((p) => materialDebts.has(p.debtId))
        .map((p) => p.source ?? p.id),
    );
    const allocations = s.allocations.filter(
      (a) => ids.has(a.saleId) && receipts.has(a.receiptId),
    );
    const offsetAllocations = s.offsetAllocations.filter(
      (a) => ids.has(a.saleId) && offsets.has(a.offsetId),
    );
    const revenue = sum(daySales.map((x) => x.amount));
    const received = sum(allocations.map((a) => a.amount));
    const deducted = sum(offsetAllocations.map((a) => a.amount));
    const materialCost = sum(dayPurchases.map((p) => p.total));
    const operatingCost =
      -sum(
        ledger.filter((e) => e.category === "expense").map((e) => e.amount),
      ) +
      sum(
        recurring
          .filter(
            (p) => p.classification === "expense" && !debtPaymentIds.has(p.id),
          )
          .map((p) => p.amount),
      );
    const otherPayments = sum(
      recurring
        .filter(
          (p) =>
            p.classification === "unclassified" && !debtPaymentIds.has(p.id),
        )
        .map((p) => p.amount),
    );
    const pending = dayDeliveries.filter((d) =>
      d.lines.some((l) => remainingQty(l) > 0),
    ).length;
    const materialCostKnown =
      dayPurchases.length > 0 ||
      (daySales.length === 0 && dayDeliveries.length === 0);
    const activity =
      daySales.length > 0 ||
      dayDeliveries.length > 0 ||
      dayPurchases.length > 0 ||
      ledger.length > 0 ||
      recurring.length > 0;
    const incomplete = pending > 0 || otherPayments > 0;
    const profit = materialCostKnown
      ? revenue - materialCost - operatingCost
      : null;
    const flow = cashFlow(ledger);
    days.push({
      date,
      materialDate,
      revenue,
      received,
      deducted,
      receivable: Math.max(0, revenue - received - deducted),
      materialCost,
      materialCostKnown,
      operatingCost,
      profit,
      pending,
      otherPayments,
      debtPaid: sum(debtPayments.map((p) => p.amount)),
      materialCashPaid:
        0 -
        sum(
          ledger
            .filter(
              (e) =>
                e.category === "purchase" ||
                supplierPaymentSources.has(e.source),
            )
            .map((e) => e.amount),
        ),
      purchasesToday: sum(
        s.purchases.filter((p) => p.date === date).map((p) => p.total),
      ),
      incoming: flow.incoming,
      outgoing: flow.outgoing,
      activity,
      provisional: incomplete || !materialCostKnown,
      status: !activity
        ? "Belum ada kegiatan"
        : !materialCostKnown
          ? "Belanja bahan belum tercatat"
          : incomplete
            ? "Sementara"
            : "Tercatat",
      sales: daySales,
      deliveries: dayDeliveries,
      purchases: dayPurchases,
      payments: allocations.map((a) => ({
        id: a.id,
        amount: a.amount,
        date: receipts.get(a.receiptId)!.date,
        source: receipts.get(a.receiptId)!.source,
        outletId: receipts.get(a.receiptId)!.outletId,
      })),
    });
  }
  const active = days.filter((d) => d.activity);
  const profitKnown = active.every((d) => d.materialCostKnown);
  return {
    filter: { from: f.from, to: f.to },
    days,
    revenue: sum(days.map((d) => d.revenue)),
    received: sum(days.map((d) => d.received)),
    deducted: sum(days.map((d) => d.deducted)),
    materialCost: sum(days.map((d) => d.materialCost)),
    operatingCost: sum(days.map((d) => d.operatingCost)),
    debtPaid: sum(days.map((d) => d.debtPaid)),
    otherPayments: sum(days.map((d) => d.otherPayments)),
    materialCashPaid: sum(days.map((d) => d.materialCashPaid)),
    profitKnown,
    profit: profitKnown ? sum(active.map((d) => d.profit!)) : null,
    provisional: active.some((d) => d.provisional),
    missingMaterialDays: active.filter((d) => !d.materialCostKnown).length,
    unallocated: sum(
      s.receipts
        .filter((r) => r.date >= f.from && r.date <= f.to)
        .map((r) => receiptFree(s, r.id)),
    ),
    chart: active.map((d) => ({
      date: d.date,
      omzet: d.revenue,
      laba: d.profit,
      masuk: d.incoming,
      keluar: d.outgoing,
    })),
  };
}

export function businessDayCsv(
  s: State,
  f: ReportFilter,
  section = "summary",
  query = "",
) {
  const r = businessDayReport(s, f),
    q = query.toLocaleLowerCase("id");
  if (section === "receipts")
    return {
      headers: [
        "tanggal_pengiriman",
        "tanggal_uang_diterima",
        "lapak_pelanggan",
        "setoran_terkait_rp",
        "sumber_id",
      ],
      rows: r.days
        .flatMap((d) =>
          d.payments.map((p) => ({
            day: d.date,
            ...p,
            name:
              s.outlets.find((o) => o.id === p.outletId)?.name ??
              "Lapak / pelanggan",
          })),
        )
        .filter((p) =>
          `${p.name} ${p.day} ${p.date}`.toLocaleLowerCase("id").includes(q),
        )
        .map((p) => [p.day, p.date, p.name, p.amount, p.source]),
    };
  if (section === "cash")
    return {
      headers: [
        "tanggal",
        "belanja_bahan_dicatat_rp",
        "uang_keluar_bahan_rp",
        "pembayaran_utang_terpisah_rp",
        "kas_masuk_aktual_rp",
        "kas_keluar_aktual_rp",
      ],
      rows: r.days
        .filter((d) => d.date.includes(q))
        .map((d) => [
          d.date,
          d.purchasesToday,
          d.materialCashPaid,
          d.debtPaid,
          d.incoming,
          d.outgoing,
        ]),
    };
  return {
    headers: [
      "tanggal_pengiriman",
      "omzet_rp",
      "setoran_terkait_sampai_saat_ini_rp",
      "potongan_setoran_rp",
      "piutang_kiriman_saat_ini_rp",
      "tanggal_belanja_bahan",
      "biaya_bahan_hari_sebelumnya_rp",
      "biaya_operasional_rp",
      "laba_harian_rp",
      "pembayaran_utang_terpisah_rp",
      "belanja_bahan_hari_ini_rp",
      "uang_keluar_bahan_hari_ini_rp",
      "kas_masuk_aktual_rp",
      "kas_keluar_aktual_rp",
      "status",
    ],
    rows: r.days
      .filter((d) =>
        `${d.date} ${d.status}`.toLocaleLowerCase("id").includes(q),
      )
      .map((d) => [
        d.date,
        d.revenue,
        d.received,
        d.deducted,
        d.receivable,
        d.materialDate,
        d.materialCostKnown ? d.materialCost : "",
        d.operatingCost,
        d.profit ?? "",
        d.debtPaid,
        d.purchasesToday,
        d.materialCashPaid,
        d.incoming,
        d.outgoing,
        d.status,
      ]),
  };
}
