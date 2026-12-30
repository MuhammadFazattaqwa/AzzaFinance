import type { State } from "@/lib/domain/types";
import {
  debtBalance,
  receiptFree,
  receiptNet,
  sum,
} from "@/lib/domain/finance";
import { dueOn, paidFor } from "@/features/recurring/schedule";
import { assert } from "@/lib/domain/errors";
import { skippedOnHoliday } from "@/features/holidays/service";

export function suggestedOutletDeduction(
  state: State,
  outletId: string | undefined,
  date: string,
  limit: number,
  ruleId = "",
) {
  if (!outletId || limit <= 0) return null;
  const choices = state.recurringRules
    .filter(
      (rule) =>
        rule.status === "active" &&
        !skippedOnHoliday(state, rule.id, date) &&
        rule.method === "outlet_offset" &&
        rule.outletId === outletId &&
        (!ruleId || rule.id === ruleId),
    )
    .flatMap((rule) => {
      const charge = state.recurringCharges.find(
        (item) => item.ruleId === rule.id && item.date === date,
      );
      if ((!charge && !dueOn(rule, date)) || date < rule.effectiveFrom)
        return [];
      const debt = state.debts.find((item) => item.id === rule.debtId),
        remaining = Math.min(
          (charge?.amount ?? rule.amount) - paidFor(state, rule.id, date),
          debt && debt.balanceKnown !== false ? debtBalance(debt) : Infinity,
        );
      return remaining > 0
        ? [
            {
              rule,
              remaining,
              amount: Math.min(remaining, limit),
              chargeDate: date,
            },
          ]
        : [];
    });
  return choices.length === 1 ? choices[0] : null;
}
export function settlementCash(
  amount: number,
  deduction: number,
  basis?: "gross" | "net",
) {
  if (basis !== "gross") return amount;
  assert(
    deduction <= amount,
    "Potongan melebihi jumlah setoran sebelum potongan.",
  );
  return amount - deduction;
}
export function reusableReceiptOffsets(
  state: State,
  receiptId: string,
  ruleId: string,
) {
  const receipt = state.receipts.find((item) => item.id === receiptId);
  if (!receipt || receipt.grossAmount !== undefined) return [];
  return state.offsets.filter((offset) => {
    const payment = state.recurringPayments.find(
        (item) => item.id === offset.paymentId,
      ),
      charge = state.recurringCharges.find(
        (item) => item.id === payment?.chargeId,
      );
    return (
      offset.outletId === receipt.outletId &&
      offset.date === receipt.date &&
      payment?.ruleId === ruleId &&
      charge?.date === receipt.date &&
      !state.receipts.some(
        (item) => item.id !== receiptId && item.source === offset.source,
      ) &&
      !state.ledger.some(
        (entry) =>
          entry.receiptId &&
          (entry.source === offset.source ||
            entry.offsetIds?.includes(offset.id)),
      )
    );
  });
}
export function receiptDeductionCorrectionInput(
  state: State,
  receiptId: string,
) {
  const receipt = state.receipts.find((item) => item.id === receiptId);
  if (
    !receipt ||
    receipt.grossAmount !== undefined ||
    state.ledger.some((entry) => entry.receiptId === receiptId)
  )
    return null;
  const candidates = state.recurringRules
    .filter(
      (rule) =>
        rule.method === "outlet_offset" && rule.outletId === receipt.outletId,
    )
    .flatMap((rule) => {
      const existing = reusableReceiptOffsets(state, receiptId, rule.id),
        pending = suggestedOutletDeduction(
          state,
          receipt.outletId,
          receipt.date,
          Infinity,
          rule.id,
        );
      const amount =
        sum(existing.map((offset) => offset.amount)) + (pending?.amount ?? 0);
      return amount > 0 ? [{ rule, amount, existing }] : [];
    });
  const suggestion = candidates.length === 1 ? candidates[0] : null;
  if (
    !suggestion ||
    receiptFree(state, receiptId) < suggestion.amount ||
    state.periods.some(
      (period) => period.date === receipt.date && period.status === "locked",
    )
  )
    return null;
  return {
    ruleId: suggestion.rule.id,
    chargeDate: receipt.date,
    amount: suggestion.amount,
    fromReceiptId: receiptId,
    expectedReceiptAmount: receiptNet(state, receiptId),
    expectedReceiptFree: receiptFree(state, receiptId),
    note: "Setoran sebelumnya dicatat sebelum potongan tanggungan.",
    ...(suggestion.existing.length
      ? { existingOffsetIds: suggestion.existing.map((offset) => offset.id) }
      : {}),
  };
}
