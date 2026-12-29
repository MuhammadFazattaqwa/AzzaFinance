"use client";
import { useId, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Check, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RecurringRule, State } from "@/lib/domain/types";
import { dateLabel, rupiah } from "@/lib/formatting";
import { canChangeStart, scheduleDescription, weekdays } from "./schedule";
import { ruleCommand, ruleInput, type RuleInput } from "./rule-input";

export function RuleEditor({
  state: s,
  initial = {},
  onClose,
}: {
  state: State;
  initial?: Partial<RecurringRule>;
  onClose: () => void;
}) {
  const [values, setValues] = useState(() => ruleInput(initial));
  const startHintId = useId();
  const [key] = useState(() => crypto.randomUUID());
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [error, setError] = useState("");
  const anchored =
    values.frequency === "fortnightly" || values.frequency === "interval";
  const startLocked = !canChangeStart(s, initial.id);
  const fixedOngoing = [
    "owner-20261229-emy",
    "owner-20261229-arisan",
    "owner-20261229-belanja",
  ].includes(initial.code ?? "");
  const command = ruleCommand(values, initial, key);
  const preview = {
    ...initial,
    ...command,
    status: "active" as const,
    scheduleFrom: command.effectiveFrom,
  } as RecurringRule;
  const update = <K extends keyof RuleInput>(field: K, value: RuleInput[K]) => {
    setValues((v) => ({ ...v, [field]: value }));
    setError("");
    setReview(false);
  };
  const linked = s.debts.find((d) => d.id === values.debtId);
  const scheduleText =
    values.frequency === "fortnightly"
      ? "Setiap 2 minggu"
      : values.frequency === "interval"
        ? `Setiap ${values.intervalDays} hari`
        : scheduleDescription(preview);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!values.name.trim()) {
      setError("Isi nama tanggungan.");
      return;
    }
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ruleCommand(values, initial, key)),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Pengaturan gagal disimpan.");
        setReview(false);
        return;
      }
      setSaved(true);
    } catch {
      setError("Gagal terhubung. Isian tetap tersimpan; coba kembali.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="dialog-header">
        <div>
          <Dialog.Title>
            {saved
              ? "Pengaturan tersimpan"
              : review
                ? "Cek pengaturan"
                : initial.id
                  ? `Atur ${initial.name}`
                  : "Tambah tanggungan"}
          </Dialog.Title>
          <Dialog.Description id="rule-description">
            {saved
              ? "Jadwal tanggungan sudah diperbarui."
              : "Atur nominal dan jadwal. Pembayaran dicatat terpisah."}
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <button
            className="icon-button"
            aria-label="Tutup pengaturan"
            disabled={busy}
          >
            <X size={18} />
          </button>
        </Dialog.Close>
      </div>
      {saved ? (
        <div className="payment-success">
          <span>
            <Check size={24} />
          </span>
          <strong>{rupiah(values.amount)}</strong>
          <p>{scheduleDescription(preview)}</p>
          <Button onClick={onClose}>Selesai</Button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="dialog-body rule-editor-body">
            {error && (
              <div className="alert alert-danger" role="alert">
                {error}
              </div>
            )}
            {review ? (
              <dl className="payment-review">
                <div>
                  <dt>Nama</dt>
                  <dd>{values.name}</dd>
                </div>
                <div>
                  <dt>Nominal</dt>
                  <dd className="payment-total">{rupiah(values.amount)}</dd>
                </div>
                <div>
                  <dt>Jadwal</dt>
                  <dd>{scheduleText}</dd>
                </div>
                <div>
                  <dt>{anchored ? "Pembayaran pertama" : "Mulai berlaku"}</dt>
                  <dd>{dateLabel(values.start)}</dd>
                </div>
                <div>
                  <dt>Pembayaran</dt>
                  <dd>
                    {values.method === "cash"
                      ? "Bayar langsung"
                      : `Potong setoran ${s.outlets.find((o) => o.id === values.outletId)?.name ?? "toko"}`}
                  </dd>
                </div>
              </dl>
            ) : (
              <>
                <div className="form-grid">
                  <label className="form-field">
                    <span>Nama tanggungan</span>
                    <input
                      aria-label="Nama tanggungan"
                      value={values.name}
                      maxLength={120}
                      required
                      onChange={(e) => update("name", e.target.value)}
                    />
                  </label>
                  <label className="form-field">
                    <span>Nominal per pembayaran (Rp)</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={1000000000000}
                      step={1}
                      aria-label="Nominal per pembayaran (Rp)"
                      value={values.amount || ""}
                      required
                      onChange={(e) => update("amount", Number(e.target.value))}
                    />
                  </label>
                  <label className="form-field">
                    <span>Jadwal pembayaran</span>
                    <select
                      aria-label="Jadwal pembayaran"
                      value={values.frequency}
                      onChange={(e) =>
                        update(
                          "frequency",
                          e.target.value as RuleInput["frequency"],
                        )
                      }
                      disabled={initial.code === "owner-20261229-emy"}
                    >
                      <option value="daily">Setiap hari</option>
                      <option value="weekly">Setiap minggu</option>
                      <option value="fortnightly">Setiap 2 minggu</option>
                      <option value="monthly">Setiap bulan</option>
                      <option value="interval">Setiap beberapa hari</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>
                      {anchored ? "Pembayaran pertama" : "Mulai berlaku"}
                    </span>
                    <input
                      type="date"
                      aria-label={
                        anchored ? "Pembayaran pertama" : "Mulai berlaku"
                      }
                      aria-describedby={
                        !anchored && startLocked ? startHintId : undefined
                      }
                      value={values.start}
                      required
                      disabled={!anchored && startLocked}
                      min={
                        anchored && initial.effectiveFrom
                          ? initial.effectiveFrom
                          : undefined
                      }
                      onChange={(e) => update("start", e.target.value)}
                    />
                    {!anchored && startLocked && (
                      <small id={startHintId}>
                        Tanggal awal dikunci karena sudah ada riwayat.
                      </small>
                    )}
                  </label>
                  {values.frequency === "weekly" && (
                    <label className="form-field">
                      <span>Hari pembayaran</span>
                      <select
                        aria-label="Hari pembayaran"
                        value={values.weekday}
                        required
                        onChange={(e) => update("weekday", e.target.value)}
                      >
                        <option value="">Pilih hari</option>
                        {weekdays.map((day, i) => (
                          <option key={day} value={i}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {values.frequency === "monthly" && (
                    <label className="form-field">
                      <span>Tanggal pembayaran</span>
                      <select
                        aria-label="Tanggal pembayaran"
                        value={values.monthDay}
                        onChange={(e) => update("monthDay", e.target.value)}
                      >
                        <option value="last">Akhir bulan</option>
                        {Array.from({ length: 31 }, (_, i) => (
                          <option key={i + 1} value={i + 1}>
                            Tanggal {i + 1}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {values.frequency === "interval" && (
                    <label className="form-field">
                      <span>Berulang setiap (hari)</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={366}
                        step={1}
                        required
                        aria-label="Berulang setiap (hari)"
                        value={values.intervalDays || ""}
                        onChange={(e) =>
                          update("intervalDays", Number(e.target.value))
                        }
                      />
                    </label>
                  )}
                </div>
                <div className="rule-schedule-preview">
                  <strong>{rupiah(values.amount)}</strong>
                  <span>
                    {scheduleText} · {anchored ? "pembayaran pertama" : "mulai"}{" "}
                    {dateLabel(values.start)}
                  </span>
                </div>
                <details className="rule-advanced">
                  <summary>Pengaturan tambahan</summary>
                  <div className="form-grid">
                    <label className="form-field">
                      <span>Cara pembayaran</span>
                      <select
                        value={values.method}
                        disabled={startLocked}
                        onChange={(e) =>
                          update(
                            "method",
                            e.target.value as RuleInput["method"],
                          )
                        }
                      >
                        <option value="cash">Bayar langsung</option>
                        <option value="outlet_offset">
                          Potong setoran toko
                        </option>
                      </select>
                    </label>
                    {values.method === "outlet_offset" && (
                      <label className="form-field">
                        <span>Toko sumber potongan</span>
                        <select
                          value={values.outletId}
                          disabled={startLocked}
                          required
                          onChange={(e) => update("outletId", e.target.value)}
                        >
                          <option value="">Pilih toko</option>
                          {s.outlets.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {initial.debtId ? (
                      <div className="rule-linked-debt">
                        <small>Utang terkait</small>
                        <strong>{linked?.creditor ?? initial.name}</strong>
                      </div>
                    ) : (
                      <label className="form-field">
                        <span>Hubungkan ke utang</span>
                        <select
                          value={values.debtId}
                          onChange={(e) => update("debtId", e.target.value)}
                          disabled={values.ongoing}
                        >
                          <option value="">Tidak dihubungkan</option>
                          {s.debts
                            .filter(
                              (d) =>
                                d.status !== "settled" &&
                                !s.recurringRules.some(
                                  (r) =>
                                    r.debtId === d.id && r.status === "active",
                                ),
                            )
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.creditor}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={values.ongoing}
                        disabled={fixedOngoing || Boolean(values.debtId)}
                        onChange={(e) => update("ongoing", e.target.checked)}
                      />
                      <span>Berjalan terus, tanpa status lunas</span>
                    </label>
                    {values.frequency === "daily" && (
                      <label className="checkbox-field">
                        <input
                          type="checkbox"
                          checked={values.attendanceRequired}
                          disabled={
                            initial.code === "owner-20261229-emy" || startLocked
                          }
                          onChange={(e) =>
                            update("attendanceRequired", e.target.checked)
                          }
                        />
                        <span>Hanya dibayar saat masuk kerja</span>
                      </label>
                    )}
                    <label className="form-field rule-note">
                      <span>Catatan</span>
                      <textarea
                        maxLength={2000}
                        value={values.note}
                        onChange={(e) => update("note", e.target.value)}
                      />
                    </label>
                  </div>
                </details>
              </>
            )}
          </div>
          <div className="dialog-footer">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={review ? () => setReview(false) : onClose}
            >
              {review ? "Ubah" : "Batal"}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={16} className="spin" />
                  Menyimpan…
                </>
              ) : review ? (
                "Simpan"
              ) : (
                <>
                  Cek ulang
                  <ArrowRight size={16} />
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
