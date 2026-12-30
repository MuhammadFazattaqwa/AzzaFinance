import type { RecurringRule, State } from "@/lib/domain/types";
import { addDays, dateLabel } from "@/lib/formatting";
import { skippedOnHoliday } from "@/features/holidays/service";

export const weekdays = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

export function canChangeStart(s: State, ruleId?: string) {
  return (
    !ruleId ||
    !(
      s.recurringCharges.some((c) => c.ruleId === ruleId) ||
      s.recurringPayments.some((p) => p.ruleId === ruleId) ||
      s.attendance.some((a) => a.ruleId === ruleId)
    )
  );
}

export function scheduleConfigured(rule: RecurringRule) {
  if (rule.frequency === "daily") return true;
  if (rule.frequency === "weekly")
    return rule.weekday !== undefined || Boolean(rule.anchorDate);
  if (rule.frequency === "monthly")
    return Boolean(rule.monthEnd || rule.monthDay || rule.anchorDate);
  return Boolean(
    rule.anchorDate && (rule.frequency !== "interval" || rule.intervalDays),
  );
}

export function scheduleDescription(rule: RecurringRule) {
  if (rule.frequency === "daily") return "Setiap hari kalender";
  if (rule.frequency === "weekly" && rule.weekday !== undefined)
    return `Setiap ${weekdays[rule.weekday]}`;
  if (rule.frequency === "monthly") {
    if (rule.monthEnd) return "Hari terakhir setiap bulan";
    if (rule.monthDay) return `Setiap tanggal ${rule.monthDay}`;
  }
  if (rule.frequency === "fortnightly")
    return `${rule.weekday === undefined ? "Setiap" : weekdays[rule.weekday] + ", setiap"} 14 hari · ${rule.anchorDate ? "mulai " + dateLabel(rule.anchorDate) : "tanggal acuan belum diisi"}`;
  if (rule.frequency === "interval")
    return `Setiap ${rule.intervalDays ?? "?"} hari · ${rule.anchorDate ? "mulai " + dateLabel(rule.anchorDate) : "tanggal acuan belum diisi"}`;
  return rule.anchorDate
    ? `Acuan ${dateLabel(rule.anchorDate)}`
    : "Tanggal pembayaran belum ditentukan";
}

export function dueOn(rule: RecurringRule, date: string) {
  if (
    rule.status === "settled" ||
    date < (rule.scheduleFrom ?? rule.effectiveFrom) ||
    (rule.settledOn && date > rule.settledOn)
  )
    return false;
  if (rule.frequency === "daily") return true;
  if (!scheduleConfigured(rule) || (rule.anchorDate && date < rule.anchorDate))
    return false;
  if (rule.frequency === "weekly" && rule.weekday !== undefined)
    return new Date(`${date}T00:00:00Z`).getUTCDay() === rule.weekday;
  if (rule.frequency === "monthly") {
    const day = rule.monthDay ?? Number(rule.anchorDate.slice(8)),
      last = new Date(
        Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0),
      ).getUTCDate();
    return (
      Number(date.slice(8)) === (rule.monthEnd ? last : Math.min(day, last))
    );
  }
  const days = Math.round(
    (Date.parse(date) - Date.parse(rule.anchorDate)) / 86400000,
  );
  return (
    days %
      (rule.frequency === "weekly"
        ? 7
        : rule.frequency === "interval"
          ? rule.intervalDays!
          : 14) ===
    0
  );
}
export function paidFor(s: State, ruleId: string, date: string) {
  const charge = s.recurringCharges.find(
    (c) => c.ruleId === ruleId && c.date === date,
  );
  return charge
    ? s.recurringPayments
        .filter((p) => p.chargeId === charge.id)
        .reduce((n, p) => n + p.amount, 0)
    : 0;
}
export function recurringAgenda(s: State, from: string, to: string) {
  const rows: {
    rule: RecurringRule;
    date: string;
    amount: number;
    paid: number;
    remaining: number;
    attendance: "present" | "absent" | "unknown" | "none";
  }[] = [];
  for (let date = from; date <= to; date = addDays(date, 1))
    for (const rule of s.recurringRules) {
      const charge = s.recurringCharges.find(
        (c) => c.ruleId === rule.id && c.date === date,
      );
      if (!charge && !dueOn(rule, date)) continue;
      const skipped = skippedOnHoliday(s, rule.id, date);
      const attendance =
        rule.attendanceRequired && skipped
          ? "absent"
          : rule.attendanceRequired
            ? (s.attendance.find((a) => a.ruleId === rule.id && a.date === date)
                ?.status ?? "unknown")
            : "none";
      const amount =
          skipped || attendance === "absent"
            ? 0
            : (charge?.amount ?? rule.amount),
        paid = paidFor(s, rule.id, date);
      rows.push({
        rule,
        date,
        amount,
        paid,
        remaining: Math.max(0, amount - paid),
        attendance,
      });
    }
  return rows;
}
export function recurringBudget(s: State, date: string, horizon: number) {
  const from = s.recurringRules
    .filter((r) => r.status === "active")
    .reduce((earliest, r) => {
      const start = r.scheduleFrom ?? r.effectiveFrom;
      return start < earliest ? start : earliest;
    }, date);
  // Unpaid scheduled days remain reserved after midnight, including days for
  // which no payment (and therefore no charge snapshot) has been recorded.
  const agenda = recurringAgenda(s, from, addDays(date, horizon - 1));
  const seen = new Set(agenda.map((a) => `${a.rule.id}/${a.date}`));
  // Preserve earlier snapshots across schedule changes and settlement.
  for (const charge of s.recurringCharges.filter((c) => c.date < date)) {
    if (seen.has(`${charge.ruleId}/${charge.date}`)) continue;
    const rule = s.recurringRules.find((r) => r.id === charge.ruleId);
    if (!rule) continue;
    const attendance = rule.attendanceRequired
      ? (s.attendance.find(
          (a) => a.ruleId === rule.id && a.date === charge.date,
        )?.status ?? "unknown")
      : "none";
    const amount =
        skippedOnHoliday(s, rule.id, charge.date) || attendance === "absent"
          ? 0
          : charge.amount,
      paid = paidFor(s, rule.id, charge.date);
    if (amount > paid)
      agenda.push({
        rule,
        date: charge.date,
        amount,
        paid,
        remaining: amount - paid,
        attendance,
      });
  }
  // A confirmed loan balance caps projected installments; original charge
  // snapshots stay immutable, including a smaller final installment.
  for (const debt of s.debts.filter((d) => d.balanceKnown !== false)) {
    let left = debt.principal + debt.interest + debt.fees;
    for (const row of agenda
      .filter((a) => a.rule.debtId === debt.id)
      .sort((a, b) => a.date.localeCompare(b.date))) {
      row.remaining = Math.min(row.remaining, left);
      row.amount = row.paid + row.remaining;
      left -= row.remaining;
    }
  }
  return {
    agenda,
    cash: agenda
      .filter((a) => a.rule.method === "cash")
      .reduce((n, a) => n + a.remaining, 0),
    offset: agenda
      .filter((a) => a.rule.method === "outlet_offset")
      .reduce((n, a) => n + a.remaining, 0),
    incomplete: s.recurringRules.filter(
      (r) => r.status === "active" && !scheduleConfigured(r),
    ).length,
    attendanceUnknown: agenda.filter((a) => a.attendance === "unknown").length,
  };
}
