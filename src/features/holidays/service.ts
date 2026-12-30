import type { BusinessHoliday, State } from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";
import { addDays } from "@/lib/formatting";
export function holidayOn(s: State, date: string) {
  return s.holidays?.find(
    (h) => h.status === "active" && h.from <= date && h.to >= date,
  );
}
export function skippedOnHoliday(s: State, ruleId: string, date: string) {
  return Boolean(holidayOn(s, date)?.skippedRuleIds.includes(ruleId));
}
export function validateHoliday(
  s: State,
  input: Pick<BusinessHoliday, "from" | "to" | "skippedRuleIds"> & {
    id?: string;
  },
) {
  assert(
    input.to >= input.from && input.to <= addDays(input.from, 365),
    "Rentang libur maksimal 366 hari dan tanggal akhir tidak boleh sebelum tanggal mulai.",
  );
  assert(
    new Set(input.skippedRuleIds).size === input.skippedRuleIds.length,
    "Tanggungan libur tidak boleh duplikat.",
  );
  assert(
    !s.holidays.some(
      (h) =>
        h.id !== input.id &&
        h.status === "active" &&
        h.from <= input.to &&
        h.to >= input.from,
    ),
    "Tanggal libur bertumpuk. Ubah catatan libur yang sudah ada.",
  );
  assert(
    !s.periods.some(
      (p) =>
        p.status === "locked" && p.date >= input.from && p.date <= input.to,
    ),
    "Rentang libur memuat periode yang dikunci.",
  );
  for (const id of input.skippedRuleIds) {
    assert(
      s.recurringRules.some(
        (r) =>
          r.id === id &&
          (r.status === "active" ||
            s.holidays
              .find((h) => h.id === input.id)
              ?.skippedRuleIds.includes(id)),
      ),
      "Pilih tanggungan yang masih aktif.",
    );
    assert(
      !s.recurringPayments.some(
        (p) =>
          p.ruleId === id &&
          s.recurringCharges.some(
            (c) =>
              c.id === p.chargeId && c.date >= input.from && c.date <= input.to,
          ),
      ),
      "Tanggungan sudah dibayar pada tanggal libur. Pembayaran lama tidak dapat ditiadakan.",
    );
  }
}
