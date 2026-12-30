import Decimal from "decimal.js";
import type { State, Debt, PriorityResult, PriorityRow } from "./types";
import { addDays } from "../formatting";
import { recurringBudget, paidFor } from "@/features/recurring/schedule";
export const exact = (n: Decimal.Value) => new Decimal(n);
export const round = (n: Decimal.Value) =>
  exact(n).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
export const sum = (values: number[]) =>
  values.reduce((a, b) => exact(a).plus(b).toNumber(), 0);
export function balance(s: State, accountId: string) {
  return sum(
    s.ledger.filter((e) => e.accountId === accountId).map((e) => e.amount),
  );
}
export function cashTotal(s: State) {
  return sum(s.accounts.map((a) => balance(s, a.id)));
}
export function reserved(s: State, accountId: string) {
  return sum(
    s.pockets.filter((p) => p.accountId === accountId).map((p) => p.amount),
  );
}
export function protectedTotal(s: State) {
  return sum(
    s.accounts.map((a) =>
      a.protected
        ? balance(s, a.id)
        : sum(
            s.pockets
              .filter((p) => p.accountId === a.id && p.protected)
              .map((p) => p.amount),
          ),
    ),
  );
}
export function savingsTotal(s: State) {
  return sum(
    s.accounts.map((a) =>
      a.kind === "savings"
        ? balance(s, a.id)
        : sum(
            s.pockets.filter((p) => p.accountId === a.id).map((p) => p.amount),
          ),
    ),
  );
}
export function debtBalance(d: Debt) {
  return sum([d.principal, d.interest, d.fees]);
}
export function saleDue(s: State, saleId: string) {
  const sale = s.sales.find((x) => x.id === saleId);
  return sale
    ? sale.amount -
        sum(
          s.offsetAllocations
            .filter((a) => a.saleId === saleId)
            .map((a) => a.amount),
        ) -
        sum(
          s.allocations.filter((a) => a.saleId === saleId).map((a) => a.amount),
        )
    : 0;
}
export function receiptFree(s: State, receiptId: string) {
  const r = s.receipts.find((x) => x.id === receiptId);
  return r
    ? receiptNet(s, r.id) -
        sum(
          s.allocations
            .filter((a) => a.receiptId === receiptId)
            .map((a) => a.amount),
        )
    : 0;
}
export function receiptNet(s: State, receiptId: string) {
  const receipt = s.receipts.find((item) => item.id === receiptId);
  return receipt
    ? receipt.amount +
        sum(
          s.ledger
            .filter(
              (entry) =>
                entry.category === "receipt_adjustment" &&
                entry.receiptId === receiptId,
            )
            .map((entry) => entry.amount),
        )
    : 0;
}
export function receiptDeducted(s: State, receiptId: string) {
  const receipt = s.receipts.find((item) => item.id === receiptId);
  if (!receipt) return 0;
  const sources = new Set([
    receipt.source,
    ...s.ledger
      .filter((entry) => entry.receiptId === receiptId)
      .map((entry) => entry.source),
  ]);
  const offsetIds = new Set(
    s.ledger
      .filter((entry) => entry.receiptId === receiptId)
      .flatMap((entry) => entry.offsetIds ?? []),
  );
  return sum(
    s.offsets
      .filter(
        (offset) =>
          (sources.has(offset.source) || offsetIds.has(offset.id)) &&
          offset.outletId === receipt.outletId,
      )
      .map((offset) => offset.amount),
  );
}
export function cashFlow(entries: State["ledger"]) {
  const adjustments = sum(
    entries
      .filter((entry) => entry.category === "receipt_adjustment")
      .map((entry) => entry.amount),
  );
  return {
    incoming:
      sum(
        entries
          .filter((entry) => entry.amount > 0)
          .map((entry) => entry.amount),
      ) + adjustments,
    outgoing: Math.abs(
      sum(
        entries
          .filter(
            (entry) =>
              entry.amount < 0 && entry.category !== "receipt_adjustment",
          )
          .map((entry) => entry.amount),
      ),
    ),
  };
}
export function outletDue(s: State, outletId: string) {
  return sum(
    s.sales.filter((x) => x.outletId === outletId).map((x) => saleDue(s, x.id)),
  );
}
export const remainingQty = (l: State["deliveries"][number]["lines"][number]) =>
  l.qty - l.sold - l.returned - l.damaged;
export function deliveryStatus(d: State["deliveries"][number]) {
  return d.lines.every((l) => remainingQty(l) === 0)
    ? "Selesai"
    : d.lines.some((l) => l.sold + l.returned + l.damaged > 0)
      ? "Sebagian"
      : "Terbuka";
}
export function priority(s: State, date: string): PriorityResult {
  const cash = cashTotal(s),
    protectedFunds = protectedTotal(s);
  // Funding pockets are released into their linked operating need, then that need is
  // counted exactly once. A pocket can fund at most its actual reserved balance.
  const used = new Map<string, number>();
  let fundedProtected = 0;
  const obligations = s.plans
    .filter(
      (p) =>
        p.status === "planned" &&
        p.mandatory &&
        p.category !== "debt" &&
        (!p.recurringRuleId ||
          (!s.recurringRules.find((r) => r.id === p.recurringRuleId)?.debtId &&
            s.recurringRules.find((r) => r.id === p.recurringRuleId)?.method !==
              "outlet_offset")) &&
        p.date <= addDays(date, s.rules.horizon),
    )
    .map((p) => ({
      ...p,
      amount: p.recurringRuleId
        ? Math.max(0, p.amount - paidFor(s, p.recurringRuleId, p.date))
        : p.amount,
    }));
  const planned = sum(
    obligations.map((p) => {
      const pocket = s.pockets.find((x) => x.id === p.pocketId);
      if (pocket) {
        const funded = Math.min(
          p.amount,
          Math.max(0, pocket.amount - (used.get(pocket.id) ?? 0)),
        );
        used.set(pocket.id, (used.get(pocket.id) ?? 0) + funded);
        if (
          pocket.protected ||
          s.accounts.find((a) => a.id === pocket.accountId)?.protected
        )
          fundedProtected += funded;
      }
      return p.amount;
    }),
  );
  // Production reserve is a minimum buffer, not an additional copy of production plans.
  const productionPlans = sum(
    obligations.filter((p) => p.category === "production").map((p) => p.amount),
  );
  const routine = recurringBudget(s, date, s.rules.horizon);
  const recurringOverlap = sum(
    s.recurringRules.map((rule) =>
      Math.min(
        sum(
          obligations
            .filter((p) => p.recurringRuleId === rule.id)
            .map((p) => p.amount),
        ),
        sum(
          routine.agenda
            .filter((a) => a.rule.id === rule.id && a.rule.method === "cash")
            .map((a) => a.remaining),
        ),
      ),
    ),
  );
  const operating =
    planned +
    Math.max(0, s.rules.productionReserve - productionPlans) +
    sum(
      routine.agenda
        .filter((a) => a.rule.method === "cash" && !a.rule.debtId)
        .map((a) => a.remaining),
    ) -
    recurringOverlap;
  const protectedNet = Math.max(0, protectedFunds - fundedProtected);
  const budget = Math.max(0, cash - protectedNet - operating);
  const rows: PriorityRow[] = s.debts
    .filter(
      (d) =>
        d.status !== "settled" &&
        (d.balanceKnown === false || debtBalance(d) > 0),
    )
    .map((d) => {
      const linked = s.recurringRules.find((r) => r.debtId === d.id);
      const scheduled = routine.agenda.filter(
        (a) =>
          a.rule.debtId === d.id && a.rule.method === "cash" && a.remaining > 0,
      );
      const dueDate = linked
        ? (scheduled.map((a) => a.date).sort()[0] ?? "")
        : d.dueDate;
      const dueAmount = linked
        ? sum(scheduled.map((a) => a.remaining))
        : d.minimum;
      const days = dueDate
        ? Math.ceil((Date.parse(dueDate) - Date.parse(date)) / 86400000)
        : null;
      const urgency =
        days === null
          ? null
          : days <= 0
            ? 100
            : days <= 3
              ? 90
              : days <= 7
                ? 70
                : days <= 30
                  ? 40
                  : 10;
      const factors = [
        urgency,
        d.operatingImpact,
        d.risk,
        d.interestFactor,
        d.commitment,
      ];
      const labels = [
        "Jatuh tempo",
        "Dampak operasional",
        "Risiko dan denda",
        "Biaya bunga",
        "Komitmen",
      ];
      const missing = labels.filter((_, i) => factors[i] === null);
      if (d.balanceKnown === false) missing.push("Saldo utang");
      const score = sum(
        factors.map((v, i) => ((v ?? 0) * s.rules.weights[i]) / 100),
      );
      const maxScore =
        score +
        sum(factors.map((v, i) => (v === null ? s.rules.weights[i] : 0)));
      const mandatory =
        Boolean(d.criticalReason) ||
        (days !== null && days <= s.rules.horizon && dueAmount > 0);
      const tier = mandatory ? 0 : dueDate ? 1 : 2;
      const reasons = [
        d.criticalReason,
        days !== null
          ? days < 0
            ? `Lewat tempo ${-days} hari`
            : days === 0
              ? "Jatuh tempo hari ini"
              : `Jatuh tempo ${days} hari lagi`
          : "Jadwal belum dikonfirmasi",
        d.terms,
      ].filter(Boolean);
      return {
        id: d.id,
        creditor: d.creditor,
        tier,
        score,
        maxScore,
        missing,
        reasons,
        dueDate,
        minimum: mandatory
          ? d.balanceKnown === false
            ? dueAmount
            : Math.min(dueAmount, debtBalance(d))
          : 0,
        balance: debtBalance(d),
        suggested: 0,
        shortfall: 0,
        label: missing.length
          ? "Perlu konfirmasi"
          : score >= 80
            ? "Kritis"
            : score >= 60
              ? "Tinggi"
              : score >= 40
                ? "Sedang"
                : "Rendah",
      };
    })
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.score - a.score ||
        (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
        b.minimum - a.minimum ||
        a.id.localeCompare(b.id),
    );
  const minimum = sum(rows.map((r) => r.minimum));
  let available = budget;
  for (const r of rows) {
    r.suggested = Math.min(available, r.minimum);
    r.shortfall = r.minimum - r.suggested;
    available -= r.suggested;
  }
  if (minimum <= budget)
    for (const r of rows) {
      const d = s.debts.find((x) => x.id === r.id)!;
      if (!d.allowExtra || r.missing.length) continue;
      const extra = Math.min(available, r.balance - r.suggested);
      r.suggested += extra;
      available -= extra;
    }
  return {
    cash,
    protected: protectedNet,
    operating,
    budget,
    operatingShortfall: Math.max(0, protectedNet + operating - cash),
    minimum,
    shortfall: Math.max(0, minimum - budget),
    remaining: available,
    rows,
  };
}
