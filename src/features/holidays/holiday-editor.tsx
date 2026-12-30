"use client";
import { useState } from "react";
import type { State, BusinessHoliday } from "@/lib/domain/types";
import { today, dateLabel, rupiah, addDays } from "@/lib/formatting";
import {
  EditorButton,
  ReviewedEditor,
  useReviewedCommand,
} from "@/components/forms/reviewed-editor";
export function HolidayButton({
  state,
  initial,
  label = "Tandai libur",
}: {
  state: State;
  initial?: BusinessHoliday;
  label?: string;
}) {
  return (
    <EditorButton label={label}>
      {(close) => (
        <HolidayEditor state={state} initial={initial} onClose={close} />
      )}
    </EditorButton>
  );
}
export function HolidayEditor({
  state: s,
  initial,
  onClose,
}: {
  state: State;
  initial?: BusinessHoliday;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(initial?.from ?? today()),
    [to, setTo] = useState(initial?.to ?? today()),
    [reason, setReason] = useState(initial?.reason ?? ""),
    [ids, setIds] = useState(initial?.skippedRuleIds ?? []);
  const flow = useReviewedCommand(),
    rules = s.recurringRules.filter(
      (r) => r.status === "active" || initial?.skippedRuleIds.includes(r.id),
    );
  return (
    <ReviewedEditor
      title={initial ? "Ubah hari libur" : "Tandai libur"}
      description="Pilih tanggal dan tanggungan yang tidak dibayar saat libur."
      flow={flow}
      onClose={onClose}
      onSubmit={(e) =>
        flow.submit(e, {
          type: "holiday",
          date: today(),
          ...(initial ? { id: initial.id } : {}),
          from,
          to,
          reason,
          skippedRuleIds: ids,
        })
      }
      summary={
        <dl className="payment-review">
          <div>
            <dt>Hari libur</dt>
            <dd>
              {dateLabel(from)} – {dateLabel(to)}
            </dd>
          </div>
          <div>
            <dt>Alasan</dt>
            <dd>{reason}</dd>
          </div>
          <div>
            <dt>Tanggungan ditiadakan</dt>
            <dd>
              {ids.length
                ? rules
                    .filter((r) => ids.includes(r.id))
                    .map((r) => r.name)
                    .join(", ")
                : "Tidak ada; seluruh tanggungan tetap berjalan"}
            </dd>
          </div>
          <div>
            <dt>Saldo utang</dt>
            <dd>Tetap; tidak ada pembayaran atau pelunasan otomatis</dd>
          </div>
        </dl>
      }
    >
      <div className="form-grid">
        <label className="form-field">
          <span>Mulai libur</span>
          <input
            type="date"
            required
            value={from}
            onChange={(e) => {
              flow.edit();
              setFrom(e.target.value);
              if (to < e.target.value) setTo(e.target.value);
            }}
          />
        </label>
        <label className="form-field">
          <span>Sampai tanggal</span>
          <input
            type="date"
            required
            min={from}
            max={from ? addDays(from, 365) : undefined}
            value={to}
            onChange={(e) => {
              flow.edit();
              setTo(e.target.value);
            }}
          />
        </label>
      </div>
      <label className="form-field">
        <span>Alasan libur</span>
        <input
          required
          maxLength={120}
          placeholder="Contoh: Tahun Baru"
          value={reason}
          onChange={(e) => {
            flow.edit();
            setReason(e.target.value);
          }}
        />
      </label>
      <fieldset className="holiday-options">
        <legend>Tanggungan yang tidak dibayar selama libur</legend>
        <p className="subtle">
          Yang tidak dicentang tetap berjalan. Pilihan ini melewati jadwal pada
          tanggal libur, tanpa mengurangi saldo utang atau memindahkan jatuh
          tempo.
        </p>
        {rules.map((r) => (
          <label className="holiday-option" key={r.id}>
            <input
              type="checkbox"
              checked={ids.includes(r.id)}
              onChange={(e) => {
                flow.edit();
                setIds((prev) =>
                  e.target.checked
                    ? [...prev, r.id]
                    : prev.filter((id) => id !== r.id),
                );
              }}
            />
            <span>
              {r.name}
              <small>{rupiah(r.amount)} per pembayaran</small>
            </span>
          </label>
        ))}
      </fieldset>
    </ReviewedEditor>
  );
}
