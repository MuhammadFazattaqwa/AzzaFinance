import type { RecurringRule } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";

export type RuleInput = {
  name: string;
  amount: number;
  frequency: RecurringRule["frequency"];
  start: string;
  weekday: string;
  monthDay: string;
  intervalDays: number;
  method: RecurringRule["method"];
  outletId: string;
  debtId: string;
  ongoing: boolean;
  attendanceRequired: boolean;
  note: string;
};

export function ruleInput(initial: Partial<RecurringRule>): RuleInput {
  const frequency = initial.frequency ?? "daily";
  const anchored = frequency === "fortnightly" || frequency === "interval";
  let start =
    (anchored
      ? initial.anchorDate || initial.effectiveFrom
      : initial.effectiveFrom) || today();
  if (anchored && initial.effectiveFrom) {
    const step = frequency === "fortnightly" ? 14 : (initial.intervalDays ?? 5);
    while (start < initial.effectiveFrom) start = addDays(start, step);
  }
  return {
    name: initial.name ?? "",
    amount: initial.amount ?? 0,
    frequency,
    start,
    weekday:
      initial.weekday !== undefined
        ? String(initial.weekday)
        : initial.anchorDate
          ? String(new Date(initial.anchorDate + "T00:00:00Z").getUTCDay())
          : "",
    monthDay: initial.monthEnd
      ? "last"
      : String(
          initial.monthDay ??
            (initial.anchorDate ? Number(initial.anchorDate.slice(8)) : 1),
        ),
    intervalDays: initial.intervalDays ?? 5,
    method: initial.method ?? "cash",
    outletId: initial.outletId ?? "",
    debtId: initial.debtId ?? "",
    ongoing: initial.ongoing ?? false,
    attendanceRequired: initial.attendanceRequired ?? false,
    note: initial.note ?? "",
  };
}

export function ruleCommand(
  input: RuleInput,
  initial: Partial<RecurringRule>,
  key: string,
  recordedOn = today(),
) {
  const anchored =
    input.frequency === "fortnightly" || input.frequency === "interval";
  return {
    type: "recurringRule" as const,
    key,
    date: recordedOn,
    ...(initial.id ? { id: initial.id } : {}),
    name: input.name.trim(),
    amount: input.amount,
    frequency: input.frequency,
    method: input.method,
    outletId: input.method === "outlet_offset" ? input.outletId : "",
    ...(input.debtId ? { debtId: input.debtId } : {}),
    ongoing: input.ongoing,
    attendanceRequired: input.frequency === "daily" && input.attendanceRequired,
    effectiveFrom: anchored
      ? (initial.effectiveFrom ?? input.start)
      : input.start,
    anchorDate: anchored ? input.start : "",
    ...(input.frequency === "weekly" && input.weekday !== ""
      ? { weekday: Number(input.weekday) }
      : {}),
    ...(input.frequency === "fortnightly" && input.start
      ? { weekday: new Date(input.start + "T00:00:00Z").getUTCDay() }
      : {}),
    ...(input.frequency === "monthly"
      ? input.monthDay === "last"
        ? { monthEnd: true }
        : { monthDay: Number(input.monthDay), monthEnd: false }
      : {}),
    ...(input.frequency === "interval"
      ? { intervalDays: input.intervalDays }
      : {}),
    note: input.note,
  };
}

export function stampRuleCommand(
  input: unknown,
  operations: { key: string; type: string; date: string }[],
  recordedOn: string,
): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const command = input as Record<string, unknown>;
  if (command.type !== "recurringRule") return input;
  const existing = operations.find(
    (o) => o.key === command.key && o.type === "recurringRule",
  );
  return { ...command, date: existing?.date ?? recordedOn };
}
