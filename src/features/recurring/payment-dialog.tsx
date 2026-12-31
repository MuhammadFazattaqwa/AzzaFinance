"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, X, ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { State } from "@/lib/domain/types";
import { today, rupiah, dateLabel } from "@/lib/formatting";
import { recurringBudget, paidFor } from "./schedule";
import { isActualBelanja, canAddBelanja } from "./actual-belanja";
import { balance, debtBalance } from "@/lib/domain/finance";

export function PaymentButton({
  state: s,
  ruleId,
  debtId,
  chargeDate,
  amount,
  variant = "default",
  disabled = false,
  label = "Bayar",
}: {
  state: State;
  ruleId?: string;
  debtId?: string;
  chargeDate?: string;
  amount?: number;
  variant?: "default" | "secondary" | "ghost" | "destructive";
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false),
    router = useRouter();
  const linkedRule = s.recurringRules.find(
    (r) => r.id === ruleId || (debtId && r.debtId === debtId),
  );
  const hasDue =
    !linkedRule ||
    canAddBelanja(s, linkedRule, chargeDate ?? today()) ||
    recurringBudget(s, today(), 1).agenda.some(
      (a) =>
        a.rule.id === linkedRule.id && a.date <= today() && a.remaining > 0,
    );
  const close = () => {
    setOpen(false);
    router.refresh();
  };
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (v) setOpen(true);
        else close();
      }}
    >
      <Dialog.Trigger asChild>
        <Button
          variant={variant}
          disabled={disabled || !hasDue}
          title={!hasDue ? "Belum ada tagihan yang dapat dibayar" : undefined}
        >
          {label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog-content payment-dialog"
          aria-describedby="payment-description"
        >
          {open && (
            <PaymentForm
              state={s}
              initialRuleId={ruleId}
              initialDebtId={debtId}
              initialChargeDate={chargeDate}
              initialAmount={amount}
              onClose={close}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PaymentForm({
  state: s,
  initialRuleId,
  initialDebtId,
  initialChargeDate,
  initialAmount,
  onClose,
}: {
  state: State;
  initialRuleId?: string;
  initialDebtId?: string;
  initialChargeDate?: string;
  initialAmount?: number;
  onClose: () => void;
}) {
  const [selectedDebt, setSelectedDebt] = useState(
    initialDebtId ??
      s.debts.find(
        (d) =>
          d.status !== "settled" &&
          (d.balanceKnown === false || debtBalance(d) > 0),
      )?.id ??
      "",
  );
  const rule = s.recurringRules.find(
    (r) =>
      r.id === initialRuleId || (!initialRuleId && r.debtId === selectedDebt),
  );
  const debt = s.debts.find((d) => d.id === (rule?.debtId ?? selectedDebt));
  const scheduled = rule
    ? recurringBudget(s, today(), 1)
        .agenda.filter(
          (a) => a.rule.id === rule.id && a.date <= today() && a.remaining > 0,
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
  const dueDate = initialChargeDate ?? scheduled[0]?.date ?? today();
  const due = scheduled.find((a) => a.date === dueDate);
  const offset = rule?.method === "outlet_offset";
  const [paid, setPaid] = useState(
    initialAmount ?? due?.remaining ?? rule?.amount ?? debt?.minimum ?? 0,
  );
  const [date, setDate] = useState(today()),
    [accountId, setAccount] = useState(
      s.accounts.find((a) => !a.protected && !a.archived)?.id ?? "",
    );
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const name = rule?.name ?? debt?.creditor ?? "utang";
  const budgetRule = rule && isActualBelanja(rule);
  const budgetAmount = rule
    ? (s.recurringCharges.find(
        (c) => c.ruleId === rule.id && c.date === dueDate,
      )?.amount ?? rule.amount)
    : 0;
  const totalAfter = rule ? paidFor(s, rule.id, dueDate) + paid : paid;
  const source = offset
    ? `Setoran ${s.outlets.find((o) => o.id === rule?.outletId)?.name ?? "toko"}`
    : (s.accounts.find((a) => a.id === accountId)?.name ?? "");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const payload = rule
        ? {
            type: "recurringPay",
            ruleId: rule.id,
            chargeDate: dueDate,
            date,
            amount: paid,
            ...(offset ? {} : { accountId }),
            key,
          }
        : {
            type: "debtPayment",
            debtId: selectedDebt,
            date,
            amount: paid,
            accountId,
            key,
          };
      const response = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Pembayaran gagal disimpan.");
        setReview(false);
        return;
      }
      setSaved(true);
    } catch {
      setError("Gagal terhubung. Coba simpan kembali.");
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
              ? "Pembayaran tersimpan"
              : review
                ? "Cek pembayaran"
                : `Bayar ${name}`}
          </Dialog.Title>
          <Dialog.Description id="payment-description">
            {saved
              ? "Saldo dan riwayat sudah diperbarui."
              : rule
                ? `Untuk kewajiban ${dateLabel(dueDate)}.`
                : "Catat uang yang sudah dibayarkan."}
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <button className="icon-button" aria-label="Tutup">
            <X size={18} />
          </button>
        </Dialog.Close>
      </div>
      {saved ? (
        <div className="payment-success">
          <span>
            <Check size={24} />
          </span>
          <strong>{rupiah(paid)}</strong>
          <p>{name}</p>
          <Button onClick={onClose}>Tutup</Button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="dialog-body">
            {error && (
              <div role="alert" className="alert alert-error">
                {error}
              </div>
            )}
            {review ? (
              <dl className="payment-review">
                <div>
                  <dt>Tanggungan</dt>
                  <dd>{name}</dd>
                </div>
                <div>
                  <dt>Nominal</dt>
                  <dd className="payment-total">{rupiah(paid)}</dd>
                </div>
                <div>
                  <dt>Tanggal</dt>
                  <dd>{dateLabel(date)}</dd>
                </div>
                <div>
                  <dt>Sumber dana</dt>
                  <dd>{source}</dd>
                </div>
                {budgetRule && (
                  <div>
                    <dt>Total belanja hari ini</dt>
                    <dd>
                      {rupiah(totalAfter)} · anggaran {rupiah(budgetAmount)}
                      {totalAfter > budgetAmount
                        ? ` · lebih ${rupiah(totalAfter - budgetAmount)}`
                        : ""}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <div className="form-grid">
                {!initialRuleId && !initialDebtId && (
                  <label className="form-field full">
                    <span>Utang</span>
                    <select
                      value={selectedDebt}
                      onChange={(e) => {
                        setSelectedDebt(e.target.value);
                        setPaid(
                          s.debts.find((d) => d.id === e.target.value)
                            ?.minimum ?? 0,
                        );
                      }}
                      required
                    >
                      {s.debts
                        .filter(
                          (d) =>
                            d.status !== "settled" &&
                            (d.balanceKnown === false || debtBalance(d) > 0),
                        )
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.creditor}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label className="form-field full">
                  <span>Nominal (Rp)</span>
                  <input
                    autoFocus
                    aria-label="Nominal (Rp)"
                    aria-describedby={
                      budgetRule ? "belanja-budget-help" : undefined
                    }
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    required
                    value={paid || ""}
                    onChange={(e) => setPaid(Number(e.target.value))}
                  />
                  {budgetRule && (
                    <small id="belanja-budget-help">
                      Anggaran {rupiah(budgetAmount)}. Isi uang yang benar-benar
                      dikeluarkan; nominal boleh lebih besar.
                    </small>
                  )}
                </label>
                <label className="form-field full">
                  <span>Tanggal bayar</span>
                  <input
                    type="date"
                    max={today()}
                    value={date}
                    required
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <label className="form-field full">
                  <span>Sumber dana</span>
                  {offset ? (
                    <input value={source} readOnly />
                  ) : (
                    <select
                      value={accountId}
                      required
                      onChange={(e) => setAccount(e.target.value)}
                    >
                      <option value="">Pilih sumber dana</option>
                      {s.accounts
                        .filter((a) => !a.protected && !a.archived)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} · {rupiah(balance(s, a.id))}
                          </option>
                        ))}
                    </select>
                  )}
                </label>
              </div>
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
