import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { emptyState, type Actor } from "@/lib/domain/types";
import { execute } from "@/lib/domain/engine";
import { today, addDays } from "@/lib/formatting";
import {
  canChangeStart,
  dueOn,
  recurringBudget,
} from "@/features/recurring/schedule";
import {
  ruleInput,
  ruleCommand,
  stampRuleCommand,
} from "@/features/recurring/rule-input";

function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  const imported = execute(
    emptyState(actor.businessId),
    { type: "recurringImport", date: today(), key: randomUUID() },
    actor,
  ).state;
  const rule = imported.recurringRules.find((r) =>
    r.code.endsWith("-pkk-seduri"),
  )!;
  return { actor, state: imported, rule };
}
describe("Simple recurring settings", () => {
  it("stores a future start today without creating future postings, cash or old charges", () => {
    const f = fixture(),
      future = addDays(today(), 2);
    const values = { ...ruleInput(f.rule), start: future };
    const command = ruleCommand(values, f.rule, randomUUID());
    expect(command.date).toBe(today());
    expect(command.effectiveFrom).toBe(future);
    const result = execute(f.state, command, f.actor).state;
    const changed = result.recurringRules.find((r) => r.id === f.rule.id)!;
    expect(dueOn(changed, today())).toBe(false);
    expect(dueOn(changed, future)).toBe(true);
    expect(result.ledger).toEqual(f.state.ledger);
    expect(result.recurringPayments).toHaveLength(0);
    expect(result.recurringCharges).toHaveLength(0);
  });
  it("can adjust a future schedule again before activation", () => {
    const f = fixture(),
      future = addDays(today(), 4);
    let state = execute(
      f.state,
      ruleCommand(
        { ...ruleInput(f.rule), start: future },
        f.rule,
        randomUUID(),
      ),
      f.actor,
    ).state;
    const pending = state.recurringRules.find((r) => r.id === f.rule.id)!;
    state = execute(
      state,
      ruleCommand(
        { ...ruleInput(pending), amount: 35000 },
        pending,
        randomUUID(),
      ),
      f.actor,
    ).state;
    expect(state.recurringRules.find((r) => r.id === f.rule.id)).toMatchObject({
      effectiveFrom: future,
      amount: 35000,
    });
    expect(state.recurringCharges).toHaveLength(0);
    expect(
      recurringBudget(state, today(), 1).agenda.some(
        (a) => a.rule.id === f.rule.id,
      ),
    ).toBe(false);
  });
  it("locks the original start once a charge or attendance record exists", () => {
    const f = fixture();
    f.state.recurringCharges.push({
      id: randomUUID(),
      ruleId: f.rule.id,
      date: today(),
      name: f.rule.name,
      amount: 30000,
      method: "cash",
    });
    expect(canChangeStart(f.state, f.rule.id)).toBe(false);
    expect(() =>
      execute(
        f.state,
        ruleCommand(
          { ...ruleInput(f.rule), start: addDays(today(), 2) },
          f.rule,
          randomUUID(),
        ),
        f.actor,
      ),
    ).toThrow("riwayat");
    expect(f.state.recurringCharges[0].amount).toBe(30000);
    const clean = fixture();
    clean.state.attendance.push({
      id: randomUUID(),
      ruleId: clean.rule.id,
      date: today(),
      status: "absent",
      note: "",
    });
    expect(canChangeStart(clean.state, clean.rule.id)).toBe(false);
  });
  it("keeps only the schedule fields relevant to the selected frequency", () => {
    const f = fixture(),
      key = randomUUID(),
      input = ruleInput(f.rule);
    expect(ruleCommand(input, f.rule, key)).not.toHaveProperty("weekday");
    expect(ruleCommand(input, f.rule, key)).not.toHaveProperty("monthDay");
    const monthly = ruleCommand(
      { ...input, frequency: "monthly", monthDay: "last" },
      f.rule,
      key,
    );
    expect(monthly).toMatchObject({ monthEnd: true, anchorDate: "" });
    expect(monthly).not.toHaveProperty("intervalDays");
    const first = addDays(today(), 2),
      fortnight = ruleCommand(
        { ...input, frequency: "fortnightly", start: first },
        f.rule,
        key,
      );
    expect(fortnight.weekday).toBe(new Date(first + "T00:00:00Z").getUTCDay());
    const result = execute(
      f.state,
      fortnight,
      f.actor,
    ).state.recurringRules.find((r) => r.id === f.rule.id)!;
    expect(dueOn(result, first)).toBe(true);
    expect(dueOn(result, addDays(first, 7))).toBe(false);
    expect(dueOn(result, addDays(first, 14))).toBe(true);
  });
  it("server-stamps settings and keeps their idempotent date on a later retry", () => {
    const f = fixture(),
      command = ruleCommand(
        ruleInput(f.rule),
        f.rule,
        randomUUID(),
        addDays(today(), 3),
      );
    const normalized = stampRuleCommand(command, [], today());
    expect(normalized).toMatchObject({ date: today() });
    const posted = execute(f.state, normalized, f.actor);
    const retry = stampRuleCommand(
      command,
      posted.state.operations,
      addDays(today(), 1),
    );
    expect(execute(posted.state, retry, f.actor).duplicate).toBe(true);
    const payment = { type: "cash", date: addDays(today(), 3) };
    expect(stampRuleCommand(payment, [], today())).toBe(payment);
  });
});
