import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";

export function reportFixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const start = addDays(today(), -2),
    middle = addDays(start, 1),
    end = today();
  const post = (c: Record<string, unknown>) => {
    const r = execute(state, { date: start, key: randomUUID(), ...c }, actor);
    state = r.state;
    return r.sourceId;
  };
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    kind: "cash",
    protected: false,
    opening: 5000000,
  });
  post({ type: "recurringImport" });
  const rule = (code: string) =>
    state.recurringRules.find((r) => r.code === `owner-20261229-${code}`)!;
  const pay = (
    code: string,
    amount: number,
    date = start,
    chargeDate = start,
  ) =>
    post({
      type: "recurringPay",
      ruleId: rule(code).id,
      amount,
      date,
      chargeDate,
      ...(rule(code).method === "cash" ? { accountId } : {}),
    });
  const productId = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  const lotId = post({
    type: "openingStock",
    productId,
    qty: 200,
    value: 200000,
    estimated: false,
    expiresOn: addDays(end, 1),
    reason: "Stok pengujian terisolasi",
  });
  const sale = () =>
    post({
      type: "directSale",
      customer: "Bu Sari",
      accountId,
      amountReceived: 11000,
      lines: [{ lotId, qty: 10, price: 2200 }],
    });
  return {
    get state() {
      return state;
    },
    actor,
    start,
    middle,
    end,
    post,
    accountId,
    rule,
    pay,
    productId,
    lotId,
    sale,
  };
}
