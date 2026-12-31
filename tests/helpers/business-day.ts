import { randomUUID } from "node:crypto";
import { execute } from "../../src/lib/domain/engine";
import { emptyState, type Actor } from "../../src/lib/domain/types";
import { today, addDays } from "../../src/lib/formatting";

export function businessDayFixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const before = addDays(today(), -4),
    day = addDays(before, 1),
    next = addDays(day, 1),
    late = today();
  const post = (c: Record<string, unknown>) => {
    const result = execute(
      state,
      { date: before, key: randomUUID(), ...c },
      actor,
    );
    state = result.state;
    return result.sourceId;
  };
  const accountId = post({
    type: "account",
    name: "DANA SETORAN",
    kind: "cash",
    opening: 5000000,
    protected: false,
  });
  const productId = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "Biji",
    price: 2200,
  });
  const materialId = post({
    type: "material",
    name: "Tahu Putih",
    unit: "Biji",
    referencePrice: 1000,
  });
  const outletId = post({
    type: "outlet",
    name: "MBAK TRI",
    contact: "",
    schedule: "",
    prices: {},
  });
  const lotId = post({
    type: "openingStock",
    productId,
    qty: 200,
    value: 200000,
    expiresOn: late,
    estimated: false,
    reason: "Stok awal pengujian",
  });
  const buy = (date = before, total = 100000, credit = false) =>
    post({
      type: "purchase",
      date,
      dailyOnly: true,
      credit,
      dueDate: "",
      accountId,
      lines: [{ materialId, qty: "100", amount: total }],
    });
  const ship = (date = day, qty = 100) =>
    post({
      type: "delivery",
      date,
      outletId,
      lines: [{ lotId, qty, price: 2200 }],
    });
  const reconcile = (
    deliveryId: string,
    amount = 0,
    date = late,
    salesDate = day,
  ) =>
    post({
      type: "reconcile",
      date,
      deliveryId,
      salesDate,
      receiptDate: date,
      receipt: amount,
      accountId,
      lines: state.deliveries
        .find((d) => d.id === deliveryId)!
        .lines.map((l) => ({
          lineId: l.id,
          sold: l.qty,
          returned: 0,
          damaged: 0,
          remaining: 0,
        })),
    });
  const receive = (amount: number, date = late) =>
    post({
      type: "receipt",
      date,
      outletId,
      accountId,
      amount,
      autoAllocate: true,
    });
  return {
    get state() {
      return state;
    },
    actor,
    before,
    day,
    next,
    late,
    post,
    accountId,
    productId,
    materialId,
    outletId,
    lotId,
    buy,
    ship,
    reconcile,
    receive,
  };
}
