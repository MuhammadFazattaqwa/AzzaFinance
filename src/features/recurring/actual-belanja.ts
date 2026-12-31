import type { RecurringRule, State } from "@/lib/domain/types";
import { dueOn } from "./schedule";
import { skippedOnHoliday } from "@/features/holidays/service";
import { today } from "@/lib/formatting";
export function isActualBelanja(rule: RecurringRule) {
  return (
    rule.code === "owner-20261229-belanja" &&
    rule.method === "cash" &&
    rule.ongoing &&
    !rule.attendanceRequired &&
    !rule.debtId
  );
}
export function canAddBelanja(s: State, rule: RecurringRule, date: string) {
  return Boolean(
    s.actualBelanjaPayments &&
    isActualBelanja(rule) &&
    rule.status === "active" &&
    date <= today() &&
    !skippedOnHoliday(s, rule.id, date) &&
    (dueOn(rule, date) ||
      s.recurringCharges.some((c) => c.ruleId === rule.id && c.date === date)),
  );
}
