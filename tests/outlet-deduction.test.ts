import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import { today, addDays } from "@/lib/formatting";
import {
  balance,
  receiptFree,
  receiptNet,
  receiptDeducted,
} from "@/lib/domain/finance";
import {
  suggestedOutletDeduction,
  receiptDeductionCorrectionInput,
} from "@/features/settlements/outlet-deduction";
import { paidFor } from "@/features/recurring/schedule";
import { report } from "@/features/reporting/service";
import { dailyBook } from "@/features/reporting/daily-book-service";

function fixture(price = 2235) {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const post = (command: Record<string, unknown>, by = actor) => {
    const result = execute(
      state,
      { date: today(), key: randomUUID(), ...command },
      by,
    );
    state = result.state;
    return result;
  };
  post({ type: "recurringImport", date: addDays(today(), -1) });
  const rule = state.recurringRules.find((item) =>
    item.code.endsWith("-mama-titik"),
  )!;
  const accountId = post({
    type: "account",
    date: addDays(today(), -1),
    name: "DANA SETORAN",
    kind: "cash",
    protected: false,
    opening: 300000,
  }).sourceId;
  const productId = post({
    type: "product",
    name: "Produk uji",
    unit: "Biji",
    price,
  }).sourceId;
  const stock = post({
    type: "openingStock",
    date: addDays(today(), -1),
    productId,
    qty: 100,
    value: 0,
    estimated: true,
    expiresOn: addDays(today(), 1),
    reason: "Stok terisolasi",
  }).sourceId;
  const deliveryId = post({
    type: "delivery",
    outletId: rule.outletId,
    lines: [{ lotId: stock, qty: 100, price }],
  }).sourceId;
  const reconcile = (extra: Record<string, unknown> = {}) =>
    post({
      type: "reconcile",
      deliveryId,
      salesDate: today(),
      receiptDate: today(),
      receipt: 223500,
      accountId,
      lines: [
        {
          lineId: state.deliveries[0].lines[0].id,
          sold: 100,
          returned: 0,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
      ...extra,
    });
  return {
    get state() {
      return state;
    },
    actor,
    post,
    rule,
    accountId,
    reconcile,
  };
}
describe("Mama Titik gross-to-net settlement and audited repair", () => {
  it("applies an ordinary outlet's full receipt to its oldest invoices without another cash deduction", () => {
    const f = fixture(),
      outletId = f.post({
        type: "outlet",
        name: "Lapak biasa",
        contact: "",
        schedule: "",
        prices: {},
      }).sourceId;
    const recent = f.post({
      type: "openingReceivable",
      date: addDays(today(), -1),
      outletId,
      amount: 40000,
      reason: "Tagihan baru",
    }).sourceId;
    const oldest = f.post({
      type: "openingReceivable",
      date: addDays(today(), -2),
      outletId,
      amount: 60000,
      reason: "Tagihan lama",
    }).sourceId;
    const ledgerBefore = f.state.ledger.length;
    f.post({
      type: "receipt",
      outletId,
      accountId: f.accountId,
      amount: 120000,
      receiptBasis: "gross",
      autoAllocate: true,
    });
    const receipt = f.state.receipts[0];
    expect(
      f.state.allocations.map((entry) => [entry.saleId, entry.amount]),
    ).toEqual([
      [oldest, 60000],
      [recent, 40000],
    ]);
    expect(receiptFree(f.state, receipt.id)).toBe(20000);
    expect(balance(f.state, f.accountId)).toBe(420000);
    expect(f.state.ledger.slice(ledgerBefore)).toMatchObject([
      { amount: 120000, category: "receipt" },
    ]);
    expect(f.state.recurringPayments).toHaveLength(0);
    expect(f.state.offsets).toHaveLength(0);
  });
  it("automatically proposes Rp50,000 once for the receipt date and posts only Rp173,500 cash", () => {
    const f = fixture();
    const suggested = suggestedOutletDeduction(
      f.state,
      f.rule.outletId,
      today(),
      223500,
    )!;
    expect(suggested.amount).toBe(50000);
    f.reconcile({
      receiptBasis: "gross",
      deduction: {
        ruleId: suggested.rule.id,
        chargeDate: today(),
        amount: suggested.amount,
      },
    });
    expect(f.state.receipts[0]).toMatchObject({
      amount: 173500,
      grossAmount: 223500,
    });
    expect(balance(f.state, f.accountId)).toBe(473500);
    expect(receiptFree(f.state, f.state.receipts[0].id)).toBe(0);
    expect(f.state.ledger.filter((entry) => entry.amount < 0)).toEqual([]);
    expect(paidFor(f.state, f.rule.id, today())).toBe(50000);
    expect(
      suggestedOutletDeduction(f.state, f.rule.outletId, today(), 223500),
    ).toBeNull();
    expect(
      dailyBook(f.state, { date: today(), received: today(), q: "" }),
    ).toMatchObject({ received: 173500, deducted: 50000 });
  });
  it("retains legacy net-receipt semantics and never subtracts the same deduction twice", () => {
    const f = fixture();
    f.reconcile({
      receipt: 173500,
      deduction: { ruleId: f.rule.id, chargeDate: today(), amount: 50000 },
    });
    expect(f.state.receipts[0].amount).toBe(173500);
    expect(balance(f.state, f.accountId)).toBe(473500);
  });
  it("reuses an already recorded daily deduction when only the cash receipt was entered gross", () => {
    const f = fixture();
    f.post({
      type: "recurringPay",
      ruleId: f.rule.id,
      chargeDate: today(),
      amount: 50000,
    });
    f.reconcile();
    const receipt = f.state.receipts[0],
      oldPayments = structuredClone(f.state.recurringPayments),
      oldOffsets = structuredClone(f.state.offsets);
    expect(receiptFree(f.state, receipt.id)).toBe(50000);
    const input = receiptDeductionCorrectionInput(f.state, receipt.id)!;
    expect(input.existingOffsetIds).toEqual([oldOffsets[0].id]);
    f.post({ type: "recurringPay", ...input });
    expect(f.state.recurringPayments).toEqual(oldPayments);
    expect(f.state.offsets).toEqual(oldOffsets);
    expect(receiptNet(f.state, receipt.id)).toBe(173500);
    expect(receiptDeducted(f.state, receipt.id)).toBe(50000);
    expect(receiptFree(f.state, receipt.id)).toBe(0);
    expect(balance(f.state, f.accountId)).toBe(473500);
    f.post({
      type: "receipt",
      outletId: f.rule.outletId,
      accountId: f.accountId,
      amount: 100000,
    });
    expect(
      receiptDeductionCorrectionInput(f.state, f.state.receipts.at(-1)!.id),
    ).toBeNull();
    expect(() =>
      f.post({
        type: "recurringPay",
        ...input,
        fromReceiptId: f.state.receipts.at(-1)!.id,
        expectedReceiptAmount: 100000,
        expectedReceiptFree: 100000,
      }),
    ).toThrow("terhubung ke setoran lain");
  });
  it("repairs the confirmed legacy receipt whose deduction and cash were posted in the same transaction", () => {
    const f = fixture();
    f.reconcile({
      deduction: { ruleId: f.rule.id, chargeDate: today(), amount: 50000 },
    });
    const receipt = f.state.receipts[0],
      before = structuredClone(f.state);
    expect(f.state.offsets[0].source).toBe(receipt.source);
    expect(receiptFree(f.state, receipt.id)).toBe(50000);
    const input = receiptDeductionCorrectionInput(f.state, receipt.id)!;
    expect(input.existingOffsetIds).toEqual([before.offsets[0].id]);
    f.post({ type: "recurringPay", ...input });
    expect(f.state.recurringPayments).toEqual(before.recurringPayments);
    expect(f.state.debtPayments).toEqual(before.debtPayments);
    expect(f.state.offsets).toEqual(before.offsets);
    expect(f.state.receipts).toEqual(before.receipts);
    expect(f.state.allocations).toEqual(before.allocations);
    expect(receiptNet(f.state, receipt.id)).toBe(173500);
    expect(receiptDeducted(f.state, receipt.id)).toBe(50000);
    expect(receiptFree(f.state, receipt.id)).toBe(0);
    expect(balance(f.state, f.accountId)).toBe(473500);
    expect(receiptDeductionCorrectionInput(f.state, receipt.id)).toBeNull();
  });
  it("repairs the pictured Rp223,500 receipt with Rp50,000 free, preserving original posted records", () => {
    const f = fixture(1735);
    f.reconcile();
    const receipt = f.state.receipts[0],
      before = structuredClone(f.state);
    expect(receiptFree(f.state, receipt.id)).toBe(50000);
    const input = receiptDeductionCorrectionInput(f.state, receipt.id)!;
    const command = { type: "recurringPay", ...input, key: randomUUID() };
    f.post(command);
    expect(f.state.receipts).toEqual(before.receipts);
    expect(f.state.allocations).toEqual(before.allocations);
    expect(f.state.sales).toEqual(before.sales);
    expect(f.state.movements).toEqual(before.movements);
    expect(receiptNet(f.state, receipt.id)).toBe(173500);
    expect(receiptFree(f.state, receipt.id)).toBe(0);
    expect(balance(f.state, f.accountId)).toBe(473500);
    expect(f.state.ledger.at(-1)).toMatchObject({
      receiptId: receipt.id,
      amount: -50000,
      category: "receipt_adjustment",
      date: receipt.date,
    });
    expect(f.state.offsets.at(-1)?.amount).toBe(50000);
    expect(paidFor(f.state, f.rule.id, today())).toBe(50000);
    const summary = report(f.state, { from: today(), to: today() });
    expect(summary).toMatchObject({ incoming: 173500, outgoing: 0 });
    expect(summary.chart[0]).toMatchObject({ masuk: 173500, keluar: 0 });
    expect(
      dailyBook(f.state, { date: today(), received: today(), q: "" }),
    ).toMatchObject({ received: 173500, deducted: 50000, unallocated: 0 });
    const after = structuredClone(f.state);
    expect(f.post(command).duplicate).toBe(true);
    expect(f.state).toEqual(after);
    expect(receiptDeductionCorrectionInput(f.state, receipt.id)).toBeNull();
    expect(() => f.post({ ...command, key: randomUUID() })).toThrow(
      "sudah dicatat",
    );
  });
  it("blocks corrections when free cash was allocated, the snapshot is stale, or another outlet is selected", () => {
    const f = fixture(1735);
    f.reconcile();
    const receipt = f.state.receipts[0],
      input = receiptDeductionCorrectionInput(f.state, receipt.id)!;
    const invoice = f.post({
      type: "openingReceivable",
      outletId: f.rule.outletId,
      amount: 10000,
      reason: "Tagihan lain",
    }).sourceId;
    f.post({
      type: "allocate",
      receiptId: receipt.id,
      saleId: invoice,
      amount: 10000,
    });
    const before = structuredClone(f.state);
    expect(() => f.post({ type: "recurringPay", ...input })).toThrow("berubah");
    expect(() =>
      f.post({ type: "recurringPay", ...input, expectedReceiptFree: 40000 }),
    ).toThrow("sudah dialokasikan");
    expect(f.state).toEqual(before);
    expect(receiptDeductionCorrectionInput(f.state, receipt.id)).toBeNull();
    expect(() =>
      f.post({
        type: "recurringPay",
        ...input,
        ruleId: f.state.recurringRules.find((rule) => rule.method === "cash")!
          .id,
      }),
    ).toThrow("sesuai toko");
  });
  it("rejects locked periods, unauthorized callers, incomplete original cash history and protected funds", () => {
    const f = fixture(1735);
    f.reconcile();
    const receipt = f.state.receipts[0],
      input = receiptDeductionCorrectionInput(f.state, receipt.id)!;
    expect(() =>
      f.post(
        { type: "recurringPay", ...input },
        { ...f.actor, role: "operator" },
      ),
    ).toThrow("pemilik");
    f.state.periods.push({
      id: randomUUID(),
      date: today(),
      status: "locked",
      reason: "Ditutup",
    });
    expect(receiptDeductionCorrectionInput(f.state, receipt.id)).toBeNull();
    expect(() => f.post({ type: "recurringPay", ...input })).toThrow("dikunci");
    f.state.periods.pop();
    f.state.accounts[0].protected = true;
    const before = structuredClone(f.state);
    expect(() => f.post({ type: "recurringPay", ...input })).toThrow(
      "terlindungi",
    );
    expect(f.state).toEqual(before);
    f.state.accounts[0].protected = false;
    f.state.ledger = f.state.ledger.filter(
      (entry) => entry.category !== "receipt",
    );
    expect(() => f.post({ type: "recurringPay", ...input })).toThrow(
      "ledger asal",
    );
  });
  it("supports partial daily deductions and a fully offset receipt without a fake zero-cash receipt", () => {
    const f = fixture();
    const first = suggestedOutletDeduction(
      f.state,
      f.rule.outletId,
      today(),
      20000,
    )!;
    f.post({
      type: "receipt",
      outletId: f.rule.outletId,
      accountId: f.accountId,
      amount: 20000,
      receiptBasis: "gross",
      deduction: {
        ruleId: f.rule.id,
        chargeDate: today(),
        amount: first.amount,
      },
    });
    expect(f.state.receipts).toEqual([]);
    expect(balance(f.state, f.accountId)).toBe(300000);
    expect(
      suggestedOutletDeduction(f.state, f.rule.outletId, today(), 100000)
        ?.amount,
    ).toBe(30000);
    expect(
      suggestedOutletDeduction(f.state, f.rule.outletId, today(), 0),
    ).toBeNull();
  });
  it("caps the last installment to a known debt balance and ignores future schedules or other outlets", () => {
    const f = fixture();
    f.post({ type: "recurringDebtSync" });
    const rule = f.state.recurringRules.find((item) => item.id === f.rule.id)!;
    f.post({
      type: "debtBalanceSet",
      debtId: rule.debtId,
      principal: 30000,
      interest: 0,
      fees: 0,
    });
    expect(
      suggestedOutletDeduction(f.state, rule.outletId, today(), 223500)?.amount,
    ).toBe(30000);
    expect(
      suggestedOutletDeduction(f.state, randomUUID(), today(), 223500),
    ).toBeNull();
    expect(
      suggestedOutletDeduction(
        f.state,
        rule.outletId,
        addDays(today(), -2),
        223500,
      ),
    ).toBeNull();
  });
  it("rolls back a stale or excessive gross deduction together with sales, returns and receipt cash", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(() =>
      f.reconcile({
        receipt: 20000,
        receiptBasis: "gross",
        deduction: { ruleId: f.rule.id, chargeDate: today(), amount: 50000 },
      }),
    ).toThrow("melebihi jumlah setoran");
    expect(f.state).toEqual(before);
  });
});
