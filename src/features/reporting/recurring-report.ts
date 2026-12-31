import type { State } from "@/lib/domain/types";
import type { ReportFilter } from "./service";
import {
  recurringAgenda,
  scheduleConfigured,
} from "@/features/recurring/schedule";
import { skippedOnHoliday } from "@/features/holidays/service";
import { sum } from "@/lib/domain/finance";
import { today } from "@/lib/formatting";

export function recurringReport(s: State, f: ReportFilter) {
  const charges = new Map(s.recurringCharges.map((c) => [c.id, c]));
  const payments = s.recurringPayments
    .filter((p) => p.date >= f.from && p.date <= f.to)
    .map((p) => {
      const charge = charges.get(p.chargeId),
        rule = s.recurringRules.find((r) => r.id === p.ruleId);
      const name = charge?.name ?? rule?.name ?? "Tanggungan";
      const method =
        p.method === "cash" ? "Pembayaran tunai" : "Potongan setoran";
      const funding =
        p.method === "cash"
          ? (s.accounts.find((a) => a.id === p.accountId)?.name ??
            "Akun tidak ditemukan")
          : (s.outlets.find((o) => o.id === p.outletId)?.name ??
            "Lapak tidak ditemukan");
      return {
        ...p,
        name,
        chargeDate: charge?.date ?? "",
        methodLabel: method,
        funding,
        search: `${name} ${method} ${funding} ${p.note}`,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  const paidByCharge = new Map<string, number>();
  for (const p of s.recurringPayments.filter((p) => p.date <= f.to))
    paidByCharge.set(
      p.chargeId,
      sum([paidByCharge.get(p.chargeId) ?? 0, p.amount]),
    );
  const schedule = recurringAgenda(s, f.from, f.to)
    .map((row) => {
      const charge = s.recurringCharges.find(
        (c) => c.ruleId === row.rule.id && c.date === row.date,
      );
      const paid = charge ? (paidByCharge.get(charge.id) ?? 0) : 0;
      const holiday = skippedOnHoliday(s, row.rule.id, row.date);
      const remaining = Math.max(0, row.amount - paid);
      const status = holiday
        ? "Ditiadakan (libur)"
        : row.attendance === "absent"
          ? "Tidak masuk"
          : row.attendance === "unknown"
            ? "Perlu kehadiran"
            : row.amount === 0 && paid === 0
              ? "Tidak ada tagihan"
              : paid >= row.amount
                ? "Terbayar"
                : paid > 0
                  ? "Terbayar sebagian"
                  : row.date > today()
                    ? "Terjadwal"
                    : "Belum dibayar";
      const name = charge?.name ?? row.rule.name;
      const method =
        (charge?.method ?? row.rule.method) === "cash"
          ? "Pembayaran tunai"
          : "Potongan setoran";
      return {
        id: `${row.rule.id}/${row.date}`,
        ruleId: row.rule.id,
        date: row.date,
        name,
        amount: row.amount,
        paid,
        remaining,
        status,
        method,
        search: `${name} ${method} ${status}`,
      };
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "id"),
    );
  return {
    payments,
    schedule,
    cashPaid: sum(
      payments.filter((p) => p.method === "cash").map((p) => p.amount),
    ),
    offsetPaid: sum(
      payments.filter((p) => p.method === "outlet_offset").map((p) => p.amount),
    ),
    totalPaid: sum(payments.map((p) => p.amount)),
    scheduled: sum(schedule.map((r) => r.amount)),
    paidForSchedule: sum(schedule.map((r) => r.paid)),
    remaining: sum(schedule.map((r) => r.remaining)),
    attendanceUnknown: schedule.filter((r) => r.status === "Perlu kehadiran")
      .length,
    incomplete: s.recurringRules.filter(
      (r) =>
        r.status === "active" &&
        r.effectiveFrom <= f.to &&
        !scheduleConfigured(r),
    ).length,
  };
}

export function recurringReportCsv(
  s: State,
  f: ReportFilter,
  section: string,
  query = "",
) {
  const r = recurringReport(s, f),
    match = (text: string) =>
      text.toLocaleLowerCase("id").includes(query.toLocaleLowerCase("id"));
  if (section === "schedule")
    return {
      headers: [
        "tanggal_kewajiban",
        "tanggungan",
        "terjadwal_rp",
        "terbayar_sampai_akhir_periode_rp",
        "sisa_sampai_akhir_periode_rp",
        "status",
        "metode",
        "ketetapan_id",
      ],
      rows: r.schedule
        .filter((r) => match(r.search))
        .map((r) => [
          r.date,
          r.name,
          r.amount,
          r.paid,
          r.remaining,
          r.status,
          r.method,
          r.ruleId,
        ]),
    };
  return {
    headers: [
      "tanggal_bayar",
      "tanggungan",
      "tanggal_kewajiban",
      "nominal_rp",
      "metode",
      "sumber_dana",
      "catatan",
      "sumber_id",
    ],
    rows: r.payments
      .filter((p) => match(p.search))
      .map((p) => [
        p.date,
        p.name,
        p.chargeDate,
        p.amount,
        p.methodLabel,
        p.funding,
        p.note,
        p.source,
      ]),
  };
}
