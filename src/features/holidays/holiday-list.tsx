import type { State } from "@/lib/domain/types";
import { dateLabel } from "@/lib/formatting";
import { HolidayButton } from "./holiday-editor";
import { CommandButton } from "@/components/forms/command-form";
export function HolidayList({ state: s }: { state: State }) {
  if (!s.holidays?.length) return null;
  return (
    <details className="panel holiday-history">
      <summary>
        Hari libur · {s.holidays.filter((h) => h.status === "active").length}{" "}
        aktif
      </summary>
      {[...s.holidays].reverse().map((h) => (
        <article key={h.id} className="holiday-row">
          <div>
            <strong>{h.reason}</strong>
            <p>
              {dateLabel(h.from)} – {dateLabel(h.to)}
              {h.status === "cancelled" ? " · Dibatalkan" : ""}
            </p>
            <small>
              {h.skippedRuleIds.length
                ? `Ditiadakan: ${h.skippedRuleIds.map((id) => s.recurringRules.find((r) => r.id === id)?.name ?? "Tanggungan").join(", ")}`
                : "Semua tanggungan tetap berjalan"}
            </small>
          </div>
          {h.status === "active" && (
            <div className="row-actions">
              <HolidayButton state={s} initial={h} label="Ubah libur" />
              <CommandButton
                state={s}
                kind="holidayCancel"
                label="Batalkan libur"
                initial={{ holidayId: h.id }}
                variant="ghost"
              />
            </div>
          )}
        </article>
      ))}
    </details>
  );
}
