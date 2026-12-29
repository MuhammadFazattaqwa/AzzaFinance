import { randomUUID } from "node:crypto";
import type { RecurringRule, State } from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";
import { addDays } from "@/lib/formatting";
import { dueOn, canChangeStart } from "./schedule";

export function validateSchedule(
  rule: Pick<
    RecurringRule,
    | "frequency"
    | "anchorDate"
    | "weekday"
    | "monthDay"
    | "monthEnd"
    | "intervalDays"
  >,
) {
  assert(
    rule.frequency !== "interval" || rule.intervalDays,
    "Isi jumlah hari untuk jadwal interval.",
  );
  assert(
    rule.frequency !== "monthly" || !rule.monthEnd || !rule.monthDay,
    "Pilih akhir bulan atau tanggal bulanan, jangan keduanya.",
  );
  if (
    ["weekly", "fortnightly"].includes(rule.frequency) &&
    rule.anchorDate &&
    rule.weekday !== undefined
  )
    assert(
      new Date(`${rule.anchorDate}T00:00:00Z`).getUTCDay() === rule.weekday,
      "Tanggal acuan tidak sesuai dengan hari pembayaran yang dipilih.",
    );
}

export function preserveSchedule(
  s: State,
  old: RecurringRule,
  next: Partial<RecurringRule>,
  date: string,
) {
  const keys = [
    "amount",
    "frequency",
    "anchorDate",
    "attendanceRequired",
    "weekday",
    "monthDay",
    "monthEnd",
    "intervalDays",
  ] as const;
  if (!keys.some((key) => old[key] !== next[key])) return;
  if (date < old.effectiveFrom && canChangeStart(s, old.id)) {
    // Editing a schedule before it starts is configuration, not a future
    // financial posting. Keep its activation date and create no old charges.
    old.scheduleFrom = old.effectiveFrom;
    return;
  }
  assert(
    date >= (old.scheduleFrom ?? old.effectiveFrom),
    "Perubahan jadwal tidak boleh mendahului jadwal yang sudah berlaku.",
  );
  for (
    let day = old.scheduleFrom ?? old.effectiveFrom;
    day < date;
    day = addDays(day, 1)
  ) {
    if (
      !dueOn(old, day) ||
      s.recurringCharges.some((v) => v.ruleId === old.id && v.date === day)
    )
      continue;
    s.recurringCharges.push({
      id: randomUUID(),
      ruleId: old.id,
      date: day,
      name: old.name,
      amount: old.amount,
      method: old.method,
    });
  }
  old.scheduleFrom = date;
}
