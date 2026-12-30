import type { State } from "@/lib/domain/types";
import type { Command } from "@/lib/domain/validation";
import { assert } from "@/lib/domain/errors";
import { validateHoliday } from "./service";
export function postHoliday(
  s: State,
  c: Extract<Command, { type: "holiday" }>,
  source: string,
) {
  const old = c.id ? s.holidays.find((h) => h.id === c.id) : undefined;
  assert(
    !c.id || old?.status === "active",
    "Catatan libur tidak ditemukan atau sudah dibatalkan.",
  );
  if (old)
    assert(
      !s.periods.some(
        (p) => p.status === "locked" && p.date >= old.from && p.date <= old.to,
      ),
      "Libur sudah masuk periode yang dikunci.",
    );
  validateHoliday(s, c);
  const data = {
    from: c.from,
    to: c.to,
    reason: c.reason,
    skippedRuleIds: c.skippedRuleIds,
  };
  if (old) Object.assign(old, data);
  else s.holidays.push({ id: source, ...data, status: "active" });
}
export function cancelHoliday(
  s: State,
  c: Extract<Command, { type: "holidayCancel" }>,
) {
  const holiday = s.holidays.find((h) => h.id === c.holidayId);
  assert(
    holiday?.status === "active",
    "Libur sudah dibatalkan atau tidak ditemukan.",
  );
  assert(
    !s.periods.some(
      (p) =>
        p.status === "locked" && p.date >= holiday.from && p.date <= holiday.to,
    ),
    "Libur sudah masuk periode yang dikunci.",
  );
  holiday.status = "cancelled";
}
