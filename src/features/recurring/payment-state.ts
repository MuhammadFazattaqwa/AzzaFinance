import type { RecurringRule, State } from "@/lib/domain/types";
import { today } from "@/lib/formatting";
import { recurringAgenda, scheduleConfigured } from "./schedule";
import { skippedOnHoliday } from "@/features/holidays/service";
export function recurringPaymentState(
  s: State,
  rule: RecurringRule,
  date: string,
  now = today(),
) {
  const row = recurringAgenda(s, date, date).find((r) => r.rule.id === rule.id);
  let label = "Belum dibayar",
    tone: "neutral" | "success" | "warning" = "warning";
  if (row && row.amount > 0 && row.paid >= row.amount) {
    label = "Terbayar";
    tone = "success";
  } else if (skippedOnHoliday(s, rule.id, date)) {
    label = "Libur";
    tone = "neutral";
  } else if (row?.attendance === "absent") {
    label = "Tidak masuk";
    tone = "neutral";
  } else if (rule.effectiveFrom > date) {
    label = "Belum mulai";
    tone = "neutral";
  } else if (!scheduleConfigured(rule)) {
    label = "Jadwal belum lengkap";
    tone = "neutral";
  } else if (!row || date > now) {
    label = "Belum jatuh tempo";
    tone = "neutral";
  } else if (row.paid > 0) {
    label = "Terbayar sebagian";
  } else if (row.attendance === "unknown") {
    label = "Kehadiran belum diisi";
  }
  return { label, tone, row };
}
