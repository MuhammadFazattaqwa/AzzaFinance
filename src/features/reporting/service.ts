import type { State, Role } from "@/lib/domain/types";
import { sum, remainingQty, saleDue, cashFlow } from "@/lib/domain/finance";
import { addDays } from "@/lib/formatting";
import { cashCategory } from "@/lib/domain/cash-category";
export type ReportFilter = {
  from: string;
  to: string;
  outletId?: string;
  accountId?: string;
  productId?: string;
};
export const privateReport = (view: string) =>
  ["debts", "savings", "recurring", "daily"].includes(view);
export const reportView = (view: string | undefined, role: Role) =>
  !view
    ? role === "owner"
      ? "daily"
      : "sales"
    : view === "profit" && role === "owner"
      ? "daily"
      : view;
export function applicableFilter(view: string, f: ReportFilter): ReportFilter {
  return {
    from: f.from,
    to: f.to,
    outletId: ["profit", "sales", "returns", "receivables"].includes(view)
      ? f.outletId
      : undefined,
    productId: [
      "profit",
      "sales",
      "returns",
      "receivables",
      "production",
    ].includes(view)
      ? f.productId
      : undefined,
    accountId: view === "cash" ? f.accountId : undefined,
  };
}
export function exportSearchText(view: string, row: unknown[]) {
  const values =
    view === "profit" || view === "sales"
      ? [row[2]]
      : view === "cash" || view === "production" || view === "receivables"
        ? [row[1]]
        : view === "returns"
          ? [row[1], row[2]]
          : [row[0]];
  return values.map((v) => String(v ?? "")).join(" ");
}
export function report(s: State, f: ReportFilter) {
  const inRange = (date: string) => date >= f.from && date <= f.to;
  const sales = s.sales.filter(
    (x) =>
      inRange(x.date) &&
      x.productId &&
      (!f.outletId || x.outletId === f.outletId) &&
      (!f.productId || x.productId === f.productId),
  );
  const ledger = s.ledger
    .filter(
      (x) => inRange(x.date) && (!f.accountId || x.accountId === f.accountId),
    )
    .map((e) => ({ ...e, category: cashCategory(s, e) }));
  const losses = s.losses.filter(
    (x) =>
      inRange(x.date) &&
      (!f.productId ||
        s.lots.find((l) => l.id === x.lotId)?.productId === f.productId) &&
      (!f.outletId ||
        s.reconciliations.find(
          (r) =>
            r.id === x.source &&
            s.deliveries.find((d) => d.id === r.deliveryId)?.outletId ===
              f.outletId,
        )),
  );
  const operational = ledger.filter((x) =>
    ["expense", "other_income"].includes(x.category),
  );
  const recurringPayments = s.recurringPayments.filter(
    (p) => inRange(p.date) && (!f.accountId || p.accountId === f.accountId),
  );
  const recurringExpenses = sum(
    recurringPayments
      .filter((p) => p.classification === "expense")
      .map((p) => p.amount),
  );
  const unclassifiedPayments = recurringPayments.filter(
    (p) => p.classification === "unclassified",
  );
  const revenue = sum(sales.map((x) => x.amount)),
    cost = sum(sales.map((x) => x.cost)),
    loss = sum(losses.map((x) => x.cost));
  const expense =
    0 -
    sum(
      operational.filter((x) => x.category === "expense").map((x) => x.amount),
    ) +
    recurringExpenses;
  const otherIncome = sum(
    operational
      .filter((x) => x.category === "other_income")
      .map((x) => x.amount),
  );
  // SKU/outlet reports show contribution after COGS and attributable damage;
  // business-wide expenses cannot be arbitrarily allocated to one SKU/outlet.
  const scoped = Boolean(f.outletId || f.productId);
  const profit =
    revenue - cost - loss - (scoped ? 0 : expense) + (scoped ? 0 : otherIncome);
  const external = ledger.filter(
    (x) => !["transfer", "opening"].includes(x.category),
  );
  const { incoming, outgoing } = cashFlow(external);
  const pending = s.deliveries.filter(
    (d) =>
      d.date <= f.to &&
      (!f.outletId || d.outletId === f.outletId) &&
      d.lines.some(
        (l) =>
          remainingQty(l) > 0 &&
          (!f.productId ||
            s.lots.find((x) => x.id === l.lotId)?.productId === f.productId),
      ),
  );
  const provisional =
    unclassifiedPayments.length > 0 ||
    pending.length > 0 ||
    sales.some((x) => x.estimated) ||
    s.batches.some((b) => inRange(b.date) && b.estimated);
  const dailyPurchases = s.purchases.filter(
    (purchase) => purchase.dailyOnly && inRange(purchase.date),
  );
  const dailyPurchaseCost = sum(
    dailyPurchases.map((purchase) => purchase.total),
  );
  const hasDailyPurchases =
    !f.outletId && !f.productId && dailyPurchases.length > 0;
  const hasUncosted =
    hasDailyPurchases ||
    sales.some((sale) => sale.uncosted) ||
    losses.some((loss) => loss.uncosted) ||
    (!f.outletId &&
      !f.productId &&
      s.movements.some(
        (move) => move.to === "material_use" && inRange(move.date),
      )) ||
    (!f.outletId &&
      s.batches.some(
        (batch) =>
          batch.uncosted &&
          inRange(batch.date) &&
          (!f.productId ||
            batch.lotIds.some(
              (id) =>
                s.lots.find((lot) => lot.id === id)?.productId === f.productId,
            )),
      ));
  const materialUseCost =
    f.outletId || f.productId
      ? 0
      : sum(
          s.movements
            .filter(
              (move) =>
                move.itemType === "material" &&
                move.to === "material_use" &&
                inRange(move.date),
            )
            .map((move) => move.cost),
        );
  const dates = new Set<string>([
    ...sales.map((x) => x.date),
    ...external.map((x) => x.date),
    ...losses.map((x) => x.date),
    ...recurringPayments.map((p) => p.date),
  ]);
  const chart = [...dates].sort().map((date) => {
    const dailySales = sales.filter((x) => x.date === date),
      dailyCash = external.filter((x) => x.date === date);
    return {
      date,
      omzet: sum(dailySales.map((x) => x.amount)),
      laba:
        sum(dailySales.map((x) => x.amount - x.cost)) -
        sum(losses.filter((x) => x.date === date).map((x) => x.cost)) +
        (scoped
          ? 0
          : sum(
              operational.filter((x) => x.date === date).map((x) => x.amount),
            ) -
            sum(
              recurringPayments
                .filter(
                  (p) => p.date === date && p.classification === "expense",
                )
                .map((p) => p.amount),
            )),
      masuk: cashFlow(dailyCash).incoming,
      keluar: cashFlow(dailyCash).outgoing,
    };
  });
  return {
    sales,
    ledger,
    losses,
    revenue,
    cost,
    loss,
    expense,
    otherIncome,
    profit,
    incoming,
    outgoing,
    pending,
    provisional,
    hasUncosted,
    materialUseCost,
    dailyPurchaseCost,
    hasDailyPurchases,
    cashSurplus: incoming - outgoing,
    unclassifiedPayments,
    chart,
    scoped,
    receivable: sum(
      s.sales
        .filter((x) => !f.outletId || x.outletId === f.outletId)
        .map((x) => saleDue(s, x.id)),
    ),
  };
}
export function parseFilter(
  params: Record<string, string | undefined>,
  date: string,
): ReportFilter {
  const valid = (s: string | undefined) =>
    s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
      ? s
      : undefined;
  const from = valid(params.from) ?? addDays(date, -6),
    to = valid(params.to) ?? date;
  if (from > to || (Date.parse(to) - Date.parse(from)) / 86400000 > 366)
    throw new Error("Pilih rentang tanggal yang valid, maksimal 366 hari.");
  return {
    from,
    to,
    outletId: params.outlet || undefined,
    accountId: params.account || undefined,
    productId: params.product || undefined,
  };
}
function csvCell(value: unknown) {
  let v = String(value ?? "");
  if (/^[=+@\t\r]/.test(v) || (/^-/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)))
    v = "'" + v;
  return `"${v.replace(/"/g, '""')}"`;
}
export function toCsv(headers: string[], rows: unknown[][]) {
  return (
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  );
}
