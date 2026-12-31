import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { balance, cashTotal, outletDue, priority } from "@/lib/domain/finance";
import { today, addDays } from "@/lib/formatting";
import {
  recurringAgenda,
  recurringBudget,
  dueOn,
  paidFor,
} from "@/features/recurring/schedule";
import { report } from "@/features/reporting/service";
import { dailyBook } from "@/features/reporting/daily-book-service";
import { recurringPaymentState } from "@/features/recurring/payment-state";
const start = addDays(today(), -2),
  next = addDays(start, 1);
function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (c: Record<string, unknown>, as = actor) => {
    const r = execute(state, { date: start, key: randomUUID(), ...c }, as);
    state = r.state;
    return r;
  };
  const account = post({
    type: "account",
    name: "Kas",
    kind: "cash",
    protected: false,
    opening: 1000000,
  }).sourceId;
  const product = post({
    type: "product",
    name: "Tahu",
    unit: "pcs",
    price: 2200,
  }).sourceId;
  const lot = post({
    type: "openingStock",
    productId: product,
    qty: 100,
    value: 100000,
    expiresOn: today(),
    estimated: false,
    reason: "Stok uji",
  }).sourceId;
  post({ type: "recurringImport" });
  const rule = (code: string) =>
    state.recurringRules.find((r) => r.code === `owner-20261229-${code}`)!;
  const pay = (
    code: string,
    amount: number,
    extra: Record<string, unknown> = {},
  ) =>
    post({
      type: "recurringPay",
      ruleId: rule(code).id,
      chargeDate: start,
      amount,
      accountId: rule(code).method === "cash" ? account : undefined,
      classification: "unclassified",
      confirmDate: false,
      note: "Uji pembayaran",
      ...extra,
    });
  const deliver = (outletId = rule("mama-titik").outletId, qty = 100) =>
    post({
      type: "delivery",
      outletId,
      lines: [{ lotId: lot, qty, price: 2200 }],
      note: "",
    }).sourceId;
  return {
    get state() {
      return state;
    },
    actor,
    post,
    rule,
    pay,
    account,
    lot,
    product,
    deliver,
  };
}
describe("Owner's fixed recurring commitments", () => {
  it("allows actual BELANJA above its daily budget without changing tomorrow's budget or historical payments", () => {
    const f = fixture(),
      key = randomUUID(),
      r = f.rule("belanja");
    const command = {
      type: "recurringPay",
      key,
      ruleId: r.id,
      chargeDate: start,
      date: start,
      amount: 66000,
      accountId: f.account,
    };
    f.post(command);
    const first = structuredClone(f.state.recurringPayments[0]);
    expect(balance(f.state, f.account)).toBe(934000);
    expect(f.state.recurringCharges[0].amount).toBe(50000);
    expect(f.state.recurringPayments[0].amount).toBe(66000);
    expect(recurringPaymentState(f.state, r, start)).toMatchObject({
      label: "Terbayar",
      row: { paid: 66000, amount: 50000, remaining: 0 },
    });
    expect(
      recurringAgenda(f.state, next, next).find((a) => a.rule.id === r.id),
    ).toMatchObject({ amount: 50000, paid: 0, remaining: 50000 });
    f.post(command);
    expect(balance(f.state, f.account)).toBe(934000);
    f.pay("belanja", 10000);
    expect(balance(f.state, f.account)).toBe(924000);
    expect(f.state.recurringPayments[0]).toEqual(first);
    expect(f.state.recurringCharges).toHaveLength(1);
    expect(recurringPaymentState(f.state, r, start).row?.paid).toBe(76000);
    const reportResult = report(f.state, { from: start, to: start });
    expect(reportResult.outgoing).toBe(76000);
  });
  it("keeps fixed obligations capped and requires the database update only for over-budget BELANJA", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    for (const [code, amount] of [
      ["arisan", 110001],
      ["motor", 41001],
      ["mama-titik", 50001],
    ] as const)
      expect(() => f.pay(code, amount)).toThrow("melebihi sisa");
    expect(f.state).toEqual(before);
    delete f.state.actualBelanjaPayments;
    expect(() => f.pay("belanja", 66000)).toThrow("migrasi 10");
    f.pay("belanja", 50000);
    expect(balance(f.state, f.account)).toBe(950000);
  });
  it("labels full and partial payments by charge date without treating tomorrow as paid", () => {
    const f = fixture(),
      r = f.rule("arisan");
    expect(recurringPaymentState(f.state, r, start).label).toBe(
      "Belum dibayar",
    );
    f.pay("arisan", 40000);
    expect(recurringPaymentState(f.state, r, start)).toMatchObject({
      label: "Terbayar sebagian",
      row: { paid: 40000, remaining: 70000 },
    });
    f.pay("arisan", 70000);
    expect(recurringPaymentState(f.state, r, start)).toMatchObject({
      label: "Terbayar",
      tone: "success",
      row: { paid: 110000, remaining: 0 },
    });
    expect(recurringPaymentState(f.state, r, next).label).toBe("Belum dibayar");
    expect(recurringPaymentState(f.state, r, addDays(today(), 1)).label).toBe(
      "Belum jatuh tempo",
    );
  });
  it("distinguishes absence, missing attendance, holiday and incomplete schedules from paid", () => {
    const f = fixture(),
      emy = f.rule("emy");
    expect(recurringPaymentState(f.state, emy, start).label).toBe(
      "Kehadiran belum diisi",
    );
    f.post({ type: "attendance", ruleId: emy.id, status: "absent" });
    expect(recurringPaymentState(f.state, emy, start)).toMatchObject({
      label: "Tidak masuk",
      row: { amount: 0, paid: 0 },
    });
    f.post({
      type: "holiday",
      from: start,
      to: start,
      reason: "Libur uji",
      skippedRuleIds: [f.rule("belanja").id],
    });
    expect(recurringPaymentState(f.state, f.rule("belanja"), start).label).toBe(
      "Libur",
    );
    expect(recurringPaymentState(f.state, f.rule("arisan"), start).label).toBe(
      "Belum dibayar",
    );
    expect(
      recurringPaymentState(
        f.state,
        { ...f.rule("arisan"), frequency: "fortnightly", anchorDate: "" },
        start,
      ).label,
    ).toBe("Jadwal belum lengkap");
  });
  it("one recurring payment updates cash and unknown debt history once, including retries", () => {
    const f = fixture(),
      rule = f.rule("motor"),
      key = randomUUID();
    const command = {
      type: "recurringPay",
      ruleId: rule.id,
      chargeDate: start,
      date: start,
      amount: 20000,
      accountId: f.account,
      key,
    };
    f.post(command);
    f.post(command);
    expect(balance(f.state, f.account)).toBe(980000);
    expect(f.state.recurringPayments).toHaveLength(1);
    expect(f.state.debtPayments).toHaveLength(1);
    expect(f.state.debtPayments[0]).toMatchObject({
      debtId: rule.debtId,
      amount: 20000,
      allocation: "pending",
      principal: 0,
    });
    expect(f.state.recurringPayments[0].debtPaymentId).toBe(
      f.state.debtPayments[0].id,
    );
  });
  it("confirmed balances allocate accrued fees, accrued interest, then principal without a second expense", () => {
    const f = fixture(),
      debtId = f.rule("motor").debtId!;
    f.post({
      type: "debtBalanceSet",
      debtId,
      principal: 100000,
      interest: 10000,
      fees: 5000,
    });
    f.pay("motor", 41000);
    const debt = f.state.debts.find((d) => d.id === debtId)!;
    expect(debt).toMatchObject({
      principal: 74000,
      interest: 0,
      fees: 0,
      balanceKnown: true,
    });
    expect(f.state.debtPayments[0]).toMatchObject({
      amount: 41000,
      fees: 5000,
      interest: 10000,
      principal: 26000,
      allocation: "applied",
    });
    expect(report(f.state, { from: start, to: start }).expense).toBe(0);
    expect(balance(f.state, f.account)).toBe(959000);
  });
  it("entering the current balance never subtracts previous unallocated payments twice", () => {
    const f = fixture(),
      debtId = f.rule("motor").debtId!;
    f.pay("motor", 20000);
    f.post({
      type: "debtBalanceSet",
      debtId,
      principal: 100000,
      interest: 0,
      fees: 0,
    });
    f.pay("motor", 21000);
    expect(f.state.debts.find((d) => d.id === debtId)?.principal).toBe(79000);
    expect(f.state.debtPayments.map((p) => p.allocation)).toEqual([
      "pending",
      "applied",
    ]);
    expect(() =>
      f.post({
        type: "debtBalanceSet",
        debtId,
        principal: 50000,
        interest: 0,
        fees: 0,
      }),
    ).toThrow("sudah dikonfirmasi");
  });
  it("a smaller final installment settles both records and releases projected future reserves", () => {
    const f = fixture(),
      debtId = f.rule("motor").debtId!;
    f.post({
      type: "debtBalanceSet",
      debtId,
      principal: 10000,
      interest: 0,
      fees: 0,
    });
    expect(
      recurringBudget(f.state, start, 7)
        .agenda.filter((a) => a.rule.debtId === debtId)
        .reduce((n, a) => n + a.remaining, 0),
    ).toBe(10000);
    f.pay("motor", 10000);
    expect(f.rule("motor").status).toBe("settled");
    expect(f.state.debts.find((d) => d.id === debtId)).toMatchObject({
      principal: 0,
      status: "settled",
    });
    expect(f.state.recurringCharges[0].amount).toBe(10000);
    expect(
      recurringBudget(f.state, start, 7)
        .agenda.filter((a) => a.rule.debtId === debtId)
        .reduce((n, a) => n + a.remaining, 0),
    ).toBe(0);
  });
  it("a final confirmed balance supersedes estimated schedule remainder without changing its snapshot", () => {
    const f = fixture(),
      debtId = f.rule("motor").debtId!;
    f.pay("motor", 20000);
    f.post({
      type: "debtBalanceSet",
      debtId,
      principal: 10000,
      interest: 0,
      fees: 0,
    });
    f.pay("motor", 10000);
    expect(f.state.recurringCharges[0].amount).toBe(41000);
    expect(f.rule("motor").status).toBe("settled");
    expect(
      recurringBudget(f.state, today(), 7)
        .agenda.filter((a) => a.rule.debtId === debtId)
        .every((a) => a.remaining === 0),
    ).toBe(true);
  });
  it("rejects premature settlement of a known balance and the duplicate payment route", () => {
    const f = fixture(),
      debtId = f.rule("motor").debtId!;
    f.post({
      type: "debtBalanceSet",
      debtId,
      principal: 100000,
      interest: 0,
      fees: 0,
    });
    expect(() =>
      f.post({
        type: "recurringSettle",
        ruleId: f.rule("motor").id,
        reason: "Belum lunas",
      }),
    ).toThrow("Sisa utang belum nol");
    expect(() =>
      f.post({
        type: "debtPayment",
        debtId,
        accountId: f.account,
        amount: 41000,
      }),
    ).toThrow("melalui tanggungan");
    expect(balance(f.state, f.account)).toBe(1000000);
  });
  it("Mama Titik creates linked noncash debt history without a duplicate cash entry", () => {
    const f = fixture();
    f.pay("mama-titik", 50000);
    expect(f.state.debtPayments[0]).toMatchObject({
      amount: 50000,
      accountId: null,
      debtId: f.rule("mama-titik").debtId,
    });
    expect(balance(f.state, f.account)).toBe(1000000);
    expect(f.state.offsets).toHaveLength(1);
  });
  it("sync is idempotent and never rewrites historical payments", () => {
    const f = fixture();
    f.pay("motor", 20000);
    const payments = structuredClone(f.state.recurringPayments),
      ledger = structuredClone(f.state.ledger);
    f.post({ type: "recurringDebtSync" });
    f.post({ type: "recurringDebtSync" });
    expect(f.state.recurringPayments).toEqual(payments);
    expect(f.state.ledger).toEqual(ledger);
    expect(f.state.debtPayments).toHaveLength(1);
    expect(f.state.debts).toHaveLength(14);
  });
  it("applies all confirmed schedules atomically without payments or changing nominal amounts", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    f.post({ type: "recurringOwnerSchedule" });
    expect(f.state.recurringRules).toHaveLength(17);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.recurringPayments).toEqual(before.recurringPayments);
    expect(f.state.recurringRules.map((r) => r.amount)).toEqual(
      before.recurringRules.map((r) => r.amount),
    );
    expect(recurringBudget(f.state, start, 7).incomplete).toBe(0);
    expect(f.rule("faza").frequency).toBe("interval");
    expect(f.rule("hutang-pkk").name).toBe("HUTANG PKK KETOK");
    expect(() => f.post({ type: "recurringOwnerSchedule" })).toThrow(
      "sudah diterapkan",
    );
  });
  it("weekly payments use Wednesday and Sunday including Sunday weekday zero", () => {
    const f = fixture();
    f.post({ type: "recurringOwnerSchedule" });
    expect(dueOn(f.rule("amarta"), "2026-12-30")).toBe(true);
    expect(dueOn(f.rule("amarta"), "2026-12-31")).toBe(false);
    expect(dueOn(f.rule("mbak-jum"), "2027-01-03")).toBe(true);
    expect(dueOn(f.rule("mbak-jum"), "2027-01-04")).toBe(false);
  });
  it("fortnightly January anchors select the correct alternating weeks", () => {
    const f = fixture();
    f.post({ type: "recurringOwnerSchedule" });
    for (const [code, first, offWeek, second] of [
      ["btpn", "2027-01-04", "2027-01-11", "2027-01-18"],
      ["mekar", "2027-01-05", "2027-01-12", "2027-01-19"],
    ]) {
      expect(dueOn(f.rule(code), first)).toBe(true);
      expect(dueOn(f.rule(code), offWeek)).toBe(false);
      expect(dueOn(f.rule(code), second)).toBe(true);
      expect(dueOn(f.rule(code), addDays(first, -14))).toBe(false);
    }
  });
  it("Faza reserves every five days from January 12 and never before that date", () => {
    const f = fixture();
    f.post({ type: "recurringOwnerSchedule" });
    for (const date of [
      "2027-01-12",
      "2027-01-17",
      "2027-01-22",
      "2027-01-27",
      "2027-02-01",
    ])
      expect(dueOn(f.rule("faza"), date)).toBe(true);
    for (const date of ["2027-01-01", "2027-01-07", "2027-01-11", "2027-01-18"])
      expect(dueOn(f.rule("faza"), date)).toBe(false);
    expect(
      recurringBudget(f.state, "2027-01-11", 1).agenda.filter(
        (r) => r.rule.id === f.rule("faza").id,
      ),
    ).toHaveLength(0);
    expect(
      recurringBudget(f.state, "2027-01-12", 1)
        .agenda.filter((r) => r.rule.id === f.rule("faza").id)
        .reduce((n, r) => n + r.remaining, 0),
    ).toBe(250000);
  });
  it("month-end follows short/leap months and the four fixed monthly days", () => {
    const f = fixture();
    f.post({ type: "recurringOwnerSchedule" });
    for (const date of ["2027-01-31", "2027-02-28", "2028-02-29", "2027-04-30"])
      expect(dueOn(f.rule("jatim"), date)).toBe(true);
    expect(dueOn(f.rule("jatim"), "2027-01-30")).toBe(false);
    expect(dueOn(f.rule("jatim"), "2028-02-28")).toBe(false);
    for (const [code, day] of [
      ["bri-ayah", 26],
      ["bri-kur", 20],
      ["bina-arta", 10],
      ["hutang-pkk", 5],
    ] as const) {
      expect(
        dueOn(f.rule(code), `2027-01-${String(day).padStart(2, "0")}`),
      ).toBe(true);
      expect(
        dueOn(f.rule(code), `2027-01-${String(day + 1).padStart(2, "0")}`),
      ).toBe(false);
    }
  });
  it("rejects invalid intervals, weekday mismatch and conflicting monthly rules", () => {
    const f = fixture();
    f.post({ type: "recurringOwnerSchedule" });
    expect(() =>
      f.post({ ...f.rule("faza"), type: "recurringRule", intervalDays: 0 }),
    ).toThrow();
    expect(() =>
      f.post({
        ...f.rule("faza"),
        type: "recurringRule",
        intervalDays: undefined,
      }),
    ).toThrow("jumlah hari");
    expect(() =>
      f.post({
        ...f.rule("btpn"),
        type: "recurringRule",
        anchorDate: "2027-01-05",
      }),
    ).toThrow("tidak sesuai");
    expect(() =>
      f.post({ ...f.rule("jatim"), type: "recurringRule", monthDay: 31 }),
    ).toThrow("jangan keduanya");
    expect(() =>
      f.post(
        { type: "recurringOwnerSchedule" },
        { ...f.actor, role: "operator" },
      ),
    ).toThrow("pemilik");
  });
  it("saves exactly 17 amounts without creating cash transactions or invented principal balances", () => {
    const f = fixture();
    expect(f.state.recurringRules).toHaveLength(17);
    const total = (freq: string) =>
      f.state.recurringRules
        .filter((r) => r.frequency === freq)
        .reduce((n, r) => n + r.amount, 0);
    expect(total("daily")).toBe(361000);
    expect(total("weekly")).toBe(585500);
    expect(total("fortnightly")).toBe(795000);
    expect(total("monthly")).toBe(9350000);
    expect(cashTotal(f.state)).toBe(1000000);
    expect(f.state.debts).toHaveLength(14);
    expect(
      f.state.debts.every(
        (d) =>
          d.balanceKnown === false &&
          d.principal === 0 &&
          d.interest === 0 &&
          d.fees === 0,
      ),
    ).toBe(true);
    expect(f.state.recurringPayments).toHaveLength(0);
    expect(f.state.recurringRules.every((r) => r.anchorDate === "")).toBe(true);
  });
  it("reapplying the policy preserves edited rules and never duplicates Mama Titik", () => {
    const f = fixture();
    f.post({ ...f.rule("motor"), type: "recurringRule", amount: 42000 });
    f.post({ type: "recurringImport" });
    expect(f.state.recurringRules).toHaveLength(17);
    expect(f.rule("motor").amount).toBe(42000);
    expect(f.state.outlets.filter((o) => o.name === "Mama Titik")).toHaveLength(
      1,
    );
  });
  it("reserves cash separately from the Rp50000 settlement deduction", () => {
    const f = fixture(),
      budget = recurringBudget(f.state, start, 1);
    expect(budget.cash).toBe(311000);
    expect(budget.offset).toBe(50000);
    expect(budget.incomplete).toBe(10);
    expect(budget.attendanceUnknown).toBe(1);
    expect(recurringBudget(f.state, start, 7).cash).toBe(2177000);
  });
  it("Emy absent costs zero; attendance does not post fictitious cash or payroll", () => {
    const f = fixture(),
      before = structuredClone(f.state.ledger);
    f.post({
      type: "attendance",
      ruleId: f.rule("emy").id,
      status: "absent",
      note: "Tidak masuk",
    });
    expect(recurringBudget(f.state, start, 1).cash).toBe(251000);
    expect(
      recurringAgenda(f.state, start, start).find((a) =>
        a.rule.code.endsWith("-emy"),
      )?.amount,
    ).toBe(0);
    expect(f.state.ledger).toEqual(before);
    expect(() => f.pay("emy", 60000)).toThrow("dinyatakan hadir");
  });
  it("carries unpaid calendar days forward without inventing pre-activation dues", () => {
    const f = fixture();
    f.post({
      type: "attendance",
      ruleId: f.rule("emy").id,
      status: "absent",
      note: "Tidak masuk",
    });
    const budget = recurringBudget(f.state, today(), 1);
    expect(budget.cash).toBe(3 * 311000 - 60000);
    expect(budget.offset).toBe(150000);
    expect(budget.agenda.every((a) => a.date >= start)).toBe(true);
    f.pay("motor", 20000);
    expect(recurringBudget(f.state, today(), 1).cash).toBe(budget.cash - 20000);
  });
  it("preserves earlier unpaid amounts when the nominal changes on a later day", () => {
    const f = fixture();
    f.post({
      ...f.rule("motor"),
      type: "recurringRule",
      date: next,
      amount: 50000,
    });
    const rows = recurringBudget(f.state, today(), 1).agenda.filter(
      (a) => a.rule.id === f.rule("motor").id,
    );
    expect(rows.map((a) => [a.date, a.amount]).sort()).toEqual(
      [
        [start, 41000],
        [next, 50000],
        [today(), 50000],
      ].sort(),
    );
    expect(f.state.recurringPayments).toHaveLength(0);
    expect(cashTotal(f.state)).toBe(1000000);
    f.pay("motor", 41000);
    expect(paidFor(f.state, f.rule("motor").id, start)).toBe(41000);
  });
  it("settlement rejects recorded unpaid installments instead of hiding their remainder", () => {
    const f = fixture();
    f.pay("motor", 20000);
    expect(() =>
      f.post({
        type: "recurringSettle",
        ruleId: f.rule("motor").id,
        date: today(),
        reason: "Pemilik mengonfirmasi lunas",
      }),
    ).toThrow("sisa pembayaran");
    const rows = recurringBudget(f.state, today(), 1).agenda.filter(
      (a) => a.rule.id === f.rule("motor").id,
    );
    expect(rows.find((r) => r.date === start)?.remaining).toBe(21000);
    expect(f.rule("motor").status).toBe("active");
  });
  it("Emy present is Rp60000, paid once and recognized once when expense is confirmed", () => {
    const f = fixture();
    expect(() => f.pay("emy", 60000)).toThrow("kehadiran");
    f.post({
      type: "attendance",
      ruleId: f.rule("emy").id,
      status: "present",
      note: "Hadir",
    });
    f.pay("emy", 60000, { classification: "expense" });
    expect(balance(f.state, f.account)).toBe(940000);
    expect(report(f.state, { from: start, to: start }).expense).toBe(60000);
    expect(recurringBudget(f.state, start, 1).cash).toBe(251000);
    expect(() => f.pay("emy", 60000)).toThrow("melebihi sisa");
    expect(() =>
      f.post({
        type: "attendance",
        ruleId: f.rule("emy").id,
        status: "absent",
        note: "Koreksi",
      }),
    ).toThrow("Bayaran sudah dicatat");
  });
  it("ordinary daily payments repeat indefinitely and do not imply full loan settlement", () => {
    const f = fixture();
    f.pay("motor", 41000);
    expect(f.rule("motor").status).toBe("active");
    expect(
      recurringAgenda(f.state, next, next).find(
        (a) => a.rule.id === f.rule("motor").id,
      )?.remaining,
    ).toBe(41000);
  });
  it("only eligible commitments can be marked fully settled; history remains", () => {
    const f = fixture();
    f.pay("motor", 41000);
    f.post({
      type: "recurringSettle",
      ruleId: f.rule("motor").id,
      reason: "Dikonfirmasi pemilik",
    });
    expect(f.rule("motor").status).toBe("settled");
    expect(
      recurringAgenda(f.state, next, next).some(
        (a) => a.rule.id === f.rule("motor").id,
      ),
    ).toBe(false);
    expect(f.state.recurringPayments).toHaveLength(1);
    for (const code of ["emy", "arisan", "belanja"])
      expect(() =>
        f.post({
          type: "recurringSettle",
          ruleId: f.rule(code).id,
          reason: "Uji",
        }),
      ).toThrow("berkelanjutan");
  });
  it("weekly and 14-day schedules require an anchor; monthly clamps to calendar month end", () => {
    const f = fixture(),
      weekly = f.rule("amarta"),
      bi = f.rule("btpn");
    expect(dueOn(weekly, start)).toBe(false);
    expect(() => f.pay("amarta", 135500)).toThrow("Jadwal belum");
    expect(dueOn({ ...weekly, anchorDate: start }, addDays(start, 7))).toBe(
      true,
    );
    expect(dueOn({ ...bi, anchorDate: start }, addDays(start, 14))).toBe(true);
    expect(dueOn({ ...bi, anchorDate: start }, addDays(start, 7))).toBe(false);
    const monthly = {
      ...f.rule("jatim"),
      effectiveFrom: "2026-01-01",
      anchorDate: "2026-01-31",
    };
    expect(dueOn(monthly, "2026-02-28")).toBe(true);
    expect(dueOn(monthly, "2028-02-29")).toBe(true);
    expect(dueOn(monthly, "2026-03-30")).toBe(false);
  });
  it("an explicitly reviewed date can record a payment before a regular weekday is known", () => {
    const f = fixture();
    f.pay("amarta", 135500, { confirmDate: true });
    expect(paidFor(f.state, f.rule("amarta").id, start)).toBe(135500);
    expect(f.rule("amarta").anchorDate).toBe("");
  });
  it("partial payments preserve charge snapshots even after future nominal changes", () => {
    const f = fixture();
    f.pay("motor", 20000);
    f.post({ ...f.rule("motor"), type: "recurringRule", amount: 50000 });
    f.pay("motor", 21000);
    expect(f.state.recurringCharges[0].amount).toBe(41000);
    expect(() => f.pay("motor", 1)).toThrow("melebihi sisa");
  });
  it("unclassified installment payments affect actual cash but do not invent profit expense", () => {
    const f = fixture();
    f.pay("motor", 41000);
    const r = report(f.state, { from: start, to: start });
    expect(r.outgoing).toBe(41000);
    expect(r.expense).toBe(0);
    expect(r.provisional).toBe(true);
    expect(r.unclassifiedPayments).toHaveLength(1);
    expect(() =>
      f.post({ type: "period", status: "locked", reason: "Uji" }),
    ).toThrow("provisional");
  });
  it("linked plans are reserved only once, including after partial and final payment", () => {
    const f = fixture();
    f.post({
      type: "rules",
      businessName: "Uji",
      weights: [30, 30, 20, 10, 10],
      horizon: 1,
      productionReserve: 0,
      directSales: true,
    });
    const plan = f.post({
      type: "plan",
      name: "Cicilan motor",
      amount: 41000,
      category: "operating",
      mandatory: true,
      debtId: "",
      pocketId: "",
      recurringRuleId: f.rule("motor").id,
    }).sourceId;
    expect(priority(f.state, start).operating).toBe(220000);
    expect(priority(f.state, start).minimum).toBe(91000);
    f.pay("motor", 20000);
    expect(priority(f.state, start).operating).toBe(220000);
    expect(priority(f.state, start).minimum).toBe(71000);
    expect(priority(f.state, start).remaining).toBe(689000);
    f.pay("motor", 21000);
    expect(f.state.plans.find((p) => p.id === plan)?.status).toBe("realized");
    expect(priority(f.state, start).remaining).toBe(689000);
  });
  it("operators cannot change fixed amounts or forge attendance/settlement", () => {
    const f = fixture(),
      operator = { ...f.actor, role: "operator" as const };
    expect(() => f.post({ type: "recurringImport" }, operator)).toThrow(
      "pemilik",
    );
    expect(() =>
      f.post(
        {
          type: "attendance",
          ruleId: f.rule("emy").id,
          status: "absent",
          note: "",
        },
        operator,
      ),
    ).toThrow("pemilik");
  });
});
describe("Mama Titik non-cash deduction integrity", () => {
  it("recognizes full revenue, net cash, paid recurring charge and zero receivable atomically", () => {
    const f = fixture(),
      delivery = f.deliver(),
      line = f.state.deliveries[0].lines[0];
    const c = {
      type: "reconcile",
      key: randomUUID(),
      date: next,
      deliveryId: delivery,
      salesDate: start,
      receiptDate: next,
      lines: [
        {
          lineId: line.id,
          sold: 100,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
      receipt: 170000,
      accountId: f.account,
      note: "Potongan Mama Titik",
      deduction: {
        ruleId: f.rule("mama-titik").id,
        chargeDate: next,
        amount: 50000,
      },
    };
    f.post(c);
    expect(report(f.state, { from: start, to: start }).revenue).toBe(220000);
    expect(balance(f.state, f.account)).toBe(1170000);
    expect(f.state.ledger.filter((e) => e.amount < 0)).toHaveLength(0);
    expect(outletDue(f.state, f.rule("mama-titik").outletId)).toBe(0);
    expect(paidFor(f.state, f.rule("mama-titik").id, next)).toBe(50000);
    expect(f.post(c).duplicate).toBe(true);
    expect(f.state.offsets).toHaveLength(1);
    const book = dailyBook(f.state, { date: start, received: next, q: "" });
    expect(book.received).toBe(170000);
    expect(book.deducted).toBe(50000);
    expect(book.revenue).toBe(220000);
  });
  it("pre-invoice deductions allocate later without a second cash entry", () => {
    const f = fixture();
    f.post({
      type: "receipt",
      date: next,
      outletId: f.rule("mama-titik").outletId,
      accountId: f.account,
      amount: 80000,
      note: "Setoran awal",
      deduction: {
        ruleId: f.rule("mama-titik").id,
        chargeDate: next,
        amount: 50000,
      },
    });
    expect(f.state.offsetAllocations).toHaveLength(0);
    const before = cashTotal(f.state),
      delivery = f.deliver(),
      line = f.state.deliveries[0].lines[0];
    f.post({
      type: "reconcile",
      date: next,
      deliveryId: delivery,
      salesDate: start,
      receiptDate: next,
      lines: [
        {
          lineId: line.id,
          sold: 100,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
      receipt: 0,
      note: "",
    });
    expect(cashTotal(f.state)).toBe(before);
    expect(outletDue(f.state, f.rule("mama-titik").outletId)).toBe(90000);
  });
  it("rejects a duplicate day's deduction and rolls back all sale, stock and cash changes", () => {
    const f = fixture();
    f.pay("mama-titik", 50000);
    const delivery = f.deliver(),
      line = f.state.deliveries[0].lines[0],
      before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "reconcile",
        deliveryId: delivery,
        salesDate: start,
        receiptDate: start,
        lines: [
          {
            lineId: line.id,
            sold: 100,
            returned: 0,
            damaged: 0,
            remaining: 0,
            saleable: false,
          },
        ],
        receipt: 170000,
        accountId: f.account,
        note: "",
        deduction: {
          ruleId: f.rule("mama-titik").id,
          chargeDate: start,
          amount: 50000,
        },
      }),
    ).toThrow("melebihi sisa");
    expect(f.state).toEqual(before);
  });
  it("rejects applying Mama Titik deductions to a different shop", () => {
    const f = fixture(),
      other = f.post({
        type: "outlet",
        name: "Toko lain",
        contact: "",
        schedule: "",
        prices: {},
      }).sourceId;
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "receipt",
        outletId: other,
        accountId: f.account,
        amount: 50000,
        note: "",
        deduction: {
          ruleId: f.rule("mama-titik").id,
          chargeDate: start,
          amount: 50000,
        },
      }),
    ).toThrow("toko ini");
    expect(f.state).toEqual(before);
  });
});
