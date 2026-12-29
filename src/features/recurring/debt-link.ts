import { randomUUID } from "node:crypto";
import type {
  RecurringRule,
  State,
  RecurringPayment,
} from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";

export function ensureDebtLink(s: State, rule: RecurringRule, source: string) {
  if (
    !rule.debtId &&
    !rule.ongoing &&
    rule.code.startsWith("owner-20261229-")
  ) {
    const debt = {
      id: randomUUID(),
      creditor: rule.name,
      principal: 0,
      interest: 0,
      fees: 0,
      balanceKnown: false,
      status: rule.status,
      dueDate: "",
      minimum: 0,
      operatingImpact: null,
      risk: null,
      interestFactor: null,
      commitment: null,
      criticalReason: "",
      allowExtra: false,
      terms: "",
      source,
    } as const;
    s.debts.push(debt);
    rule.debtId = debt.id;
  }
  if (!rule.debtId) return;
  assert(
    s.debts.some((d) => d.id === rule.debtId),
    "Utang terkait tidak ditemukan.",
  );
  const debt = s.debts.find((d) => d.id === rule.debtId)!;
  assert(
    rule.status !== "active" ||
      (debt.status !== "settled" &&
        (debt.balanceKnown === false ||
          debt.principal + debt.interest + debt.fees > 0)),
    "Utang sudah lunas. Gunakan utang aktif untuk jadwal baru.",
  );
  assert(
    !s.recurringRules.some(
      (r) =>
        r.id !== rule.id && r.debtId === rule.debtId && r.status === "active",
    ),
    "Utang ini sudah memiliki jadwal tanggungan aktif.",
  );
}

export function postLinkedDebt(
  s: State,
  rule: RecurringRule,
  payment: RecurringPayment,
  source: string,
) {
  if (!rule.debtId) return;
  const debt = s.debts.find((d) => d.id === rule.debtId)!;
  assert(debt.status !== "settled", "Utang sudah lunas.");
  assert(
    !debt.balanceAsOf || payment.date >= debt.balanceAsOf,
    "Pembayaran mendahului tanggal saldo utang yang dikonfirmasi.",
  );
  let principal = 0,
    interest = 0,
    fees = 0;
  if (debt.balanceKnown !== false) {
    assert(
      payment.amount <= debt.principal + debt.interest + debt.fees,
      "Pembayaran melebihi sisa utang.",
    );
    // Existing interest/fees are already accrued liabilities. No new interest
    // or expense is invented when paying them.
    fees = Math.min(payment.amount, debt.fees);
    interest = Math.min(payment.amount - fees, debt.interest);
    principal = payment.amount - fees - interest;
    debt.fees -= fees;
    debt.interest -= interest;
    debt.principal -= principal;
    debt.minimum = Math.max(0, debt.minimum - payment.amount);
    payment.classification = "debt";
  }
  const id = source;
  payment.debtPaymentId = id;
  s.debtPayments.push({
    id,
    source,
    recurringPaymentId: payment.id,
    date: payment.date,
    debtId: debt.id,
    accountId: payment.accountId || null,
    amount: payment.amount,
    principal,
    interest,
    fees,
    allocation: debt.balanceKnown === false ? "pending" : "applied",
  });
  if (
    debt.balanceKnown !== false &&
    debt.principal + debt.interest + debt.fees === 0
  ) {
    debt.status = "settled";
    rule.status = "settled";
    rule.settledOn = payment.date;
  }
}

export function syncRecurringDebts(s: State, source: string) {
  for (const rule of s.recurringRules) {
    ensureDebtLink(s, rule, source);
    if (!rule.debtId) continue;
    for (const p of s.recurringPayments.filter((p) => p.ruleId === rule.id)) {
      if (s.debtPayments.some((d) => d.recurringPaymentId === p.id)) continue;
      // Historical postings stay immutable; backfill only their reference and
      // payment history. An unknown opening balance cannot be reduced twice.
      s.debtPayments.push({
        id: p.id,
        source: p.source,
        recurringPaymentId: p.id,
        debtId: rule.debtId,
        date: p.date,
        accountId: p.accountId || null,
        principal: 0,
        interest: 0,
        fees: 0,
        amount: p.amount,
        allocation: "pending",
      });
    }
  }
}
