import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import {
  cashTotal,
  balance,
  priority,
  outletDue,
  receiptFree,
  savingsTotal,
  sum,
  remainingQty,
  deliveryStatus,
} from "@/lib/domain/finance";
import { report, toCsv, parseFilter } from "@/features/reporting/service";

import { today, addDays } from "@/lib/formatting";
const date = addDays(today(), -1),
  monday = addDays(date, -1),
  actor: Actor = { id: randomUUID(), businessId: randomUUID(), role: "owner" };
function fixture() {
  let state = emptyState(actor.businessId);
  function post(command: Record<string, unknown>, as = actor) {
    const result = execute(
      state,
      { date: monday, key: randomUUID(), ...command },
      as,
    );
    state = result.state;
    return result;
  }
  const cash = post({
    type: "account",
    name: "Kas uji",
    kind: "cash",
    protected: false,
    opening: 1000000,
  }).sourceId;
  const savings = post({
    type: "account",
    name: "Tabungan uji",
    kind: "savings",
    protected: false,
    opening: 0,
  }).sourceId;
  const product = post({
    type: "product",
    name: "Tahu Bakso",
    unit: "pcs",
    price: 2200,
  }).sourceId;
  const outlet = post({
    type: "outlet",
    name: "Lapak uji",
    contact: "",
    schedule: "",
    prices: {},
  }).sourceId;
  const material = post({
    type: "material",
    name: "Kemasan",
    unit: "siklus",
  }).sourceId;
  function produce(qty = 100, cost = 100000) {
    post({
      type: "purchase",
      supplier: "Pemasok uji",
      credit: false,
      dueDate: "",
      accountId: cash,
      lines: [{ materialId: material, qty: "5", amount: cost }],
    });
    return post({
      type: "production",
      inputs: [{ materialId: material, qty: "5" }],
      outputs: [{ productId: product, qty, cost, expiresOn: addDays(date, 2) }],
      directCost: 0,
      estimated: false,
      note: "",
    }).state.lots.at(-1)!.id;
  }
  function deliver(qty = 100) {
    const lot = produce();
    return post({
      type: "delivery",
      outletId: outlet,
      lines: [{ lotId: lot, qty, price: 2200 }],
      note: "",
    }).sourceId;
  }
  function reconcile(
    deliveryId: string,
    sold = 85,
    returned = 12,
    damaged = 3,
    remaining = 0,
    receipt = 150000,
  ) {
    const d = state.deliveries.find((x) => x.id === deliveryId)!;
    return post({
      type: "reconcile",
      date,
      deliveryId,
      salesDate: monday,
      receiptDate: date,
      lines: [
        {
          lineId: d.lines[0].id,
          sold,
          returned,
          damaged,
          remaining,
          saleable: true,
        },
      ],
      receipt,
      accountId: cash,
      note: "",
    });
  }
  return {
    get state() {
      return state;
    },
    post,
    cash,
    savings,
    product,
    outlet,
    material,
    produce,
    deliver,
    reconcile,
  };
}
describe("PRD acceptance: inventory and settlements", () => {
  it("stored drafts change no stock or cash and can be posted only once", () => {
    const f = fixture(),
      before = cashTotal(f.state);
    const draft = f.post({
      type: "draft",
      kind: "cash",
      payload: {
        type: "cash",
        date: monday,
        accountId: f.cash,
        amount: 12000,
        category: "expense",
        description: "Dari draf",
      },
    }).sourceId;
    expect(cashTotal(f.state)).toBe(before);
    expect(f.state.drafts[0].status).toBe("draft");
    f.post({ ...f.state.drafts[0].payload, draftId: draft });
    expect(cashTotal(f.state)).toBe(before - 12000);
    expect(f.state.drafts[0].status).toBe("posted");
    expect(() =>
      f.post({ ...f.state.drafts[0].payload, draftId: draft }),
    ).toThrow("Draf sudah diposting");
    expect(cashTotal(f.state)).toBe(before - 12000);
  });
  it("append-only movements reconcile warehouse material and lot quantities", () => {
    const f = fixture(),
      d = f.deliver();
    f.reconcile(d);
    for (const lot of f.state.lots) {
      const warehouse = f.state.movements
        .filter((m) => m.lotId === lot.id)
        .reduce(
          (n, m) =>
            n +
            (m.to === "warehouse" ? Number(m.qty) : 0) -
            (m.from === "warehouse" ? Number(m.qty) : 0),
          0,
        );
      expect(warehouse).toBe(lot.ready);
    }
    const raw = f.state.movements
      .filter((m) => m.itemType === "material")
      .reduce(
        (n, m) =>
          n +
          (m.to === "warehouse" ? Number(m.qty) : 0) -
          (m.from === "warehouse" ? Number(m.qty) : 0),
        0,
      );
    expect(raw).toBe(Number(f.state.materials[0].qty));
  });
  it("a historical product selling unit cannot change after lots exist", () => {
    const f = fixture();
    f.produce();
    expect(() =>
      f.post({
        type: "product",
        id: f.product,
        name: "Tahu Bakso",
        unit: "paket",
        price: 2200,
        active: true,
      }),
    ).toThrow("Satuan produk");
  });
  it("AC-01 source scenario remains a conditional simulation", () => {
    const revenue = sum([300 * 2200, 14 * 11000, 80 * 4500, 80 * 1800]),
      cost = sum([
        187500, 120000, 100000, 40000, 40000, 340000, 10000, 20000, 20000,
      ]);
    expect(revenue).toBe(1318000);
    expect(cost).toBe(877500);
    expect(revenue - cost).toBe(440500);
  });
  it("AC-02 material purchase is consumed by usage, not fully expensed", () => {
    const f = fixture();
    f.post({
      type: "purchase",
      supplier: "Uji",
      credit: false,
      dueDate: "",
      accountId: f.cash,
      lines: [{ materialId: f.material, qty: "5", amount: 100000 }],
    });
    f.post({
      type: "production",
      inputs: [{ materialId: f.material, qty: "1" }],
      outputs: [
        { productId: f.product, qty: 10, cost: 20000, expiresOn: date },
      ],
      directCost: 0,
      estimated: false,
      note: "",
    });
    expect(f.state.materials[0]).toMatchObject({ qty: "4", value: 80000 });
    expect(f.state.batches[0].totalCost).toBe(20000);
    expect(balance(f.state, f.cash)).toBe(900000);
    expect(report(f.state, { from: monday, to: date }).profit).toBe(0);
  });
  it("cash material purchases can be posted without a supplier", () => {
    const f = fixture();
    const purchase = f.post({
      type: "purchase",
      credit: false,
      dueDate: "",
      accountId: f.cash,
      lines: [{ materialId: f.material, qty: "5", amount: 100000 }],
    });
    expect(f.state.purchases[0].supplier).toBeUndefined();
    expect(f.state.materials[0]).toMatchObject({ qty: "5", value: 100000 });
    expect(balance(f.state, f.cash)).toBe(900000);
    expect(
      f.state.ledger.find((entry) => entry.source === purchase.sourceId)
        ?.description,
    ).toBe(`Pembelian bahan · #${purchase.sourceId.slice(0, 8)}`);
  });
  it("credit purchases without a supplier retain distinct source-linked debts", () => {
    const f = fixture(),
      sources = [];
    for (const supplier of [undefined, ""])
      sources.push(
        f.post({
          type: "purchase",
          supplier,
          credit: true,
          dueDate: "",
          lines: [{ materialId: f.material, qty: "1", amount: 10000 }],
        }).sourceId,
      );
    expect(balance(f.state, f.cash)).toBe(1000000);
    expect(f.state.debts).toHaveLength(2);
    expect(new Set(f.state.debts.map((debt) => debt.creditor)).size).toBe(2);
    for (const source of sources)
      expect(
        f.state.debts.find((debt) => debt.source === source)?.creditor,
      ).toBe(`Pembelian bahan · #${source.slice(0, 8)}`);
    expect(
      f.state.purchases.every((purchase) => purchase.supplier === undefined),
    ).toBe(true);
  });
  it("opening material stock leaves cash unchanged and later purchases add only the new stock", () => {
    const f = fixture();
    f.post({
      type: "openingMaterial",
      materialId: f.material,
      qty: "5",
      value: 100000,
      reason: "Sisa bahan sebelum mulai mencatat",
    });
    expect(balance(f.state, f.cash)).toBe(1000000);
    f.post({
      type: "purchase",
      credit: false,
      dueDate: "",
      accountId: f.cash,
      lines: [{ materialId: f.material, qty: "2", amount: 50000 }],
    });
    expect(f.state.materials[0]).toMatchObject({ qty: "7", value: 150000 });
    expect(balance(f.state, f.cash)).toBe(950000);
    expect(f.state.batches).toEqual([]);
  });
  it("AC-03 delivery moves goods without revenue/cash; insufficient stock rolls back", () => {
    const f = fixture(),
      lot = f.produce();
    const before = cashTotal(f.state);
    f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: lot, qty: 100, price: 2200 }],
      note: "",
    });
    expect(f.state.lots[0].ready).toBe(0);
    expect(f.state.sales).toHaveLength(0);
    expect(cashTotal(f.state)).toBe(before);
    const snapshot = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "delivery",
        outletId: f.outlet,
        lines: [{ lotId: lot, qty: 1, price: 2200 }],
        note: "",
      }),
    ).toThrow("stok siap 0");
    expect(f.state).toEqual(snapshot);
  });
  it("AC-04 Monday sales, Tuesday cash, actual receivable and historical returns", () => {
    const f = fixture(),
      d = f.deliver();
    f.reconcile(d);
    expect(report(f.state, { from: monday, to: monday }).revenue).toBe(187000);
    expect(report(f.state, { from: date, to: date }).incoming).toBe(150000);
    expect(outletDue(f.state, f.outlet)).toBe(37000);
    expect(f.state.lots[0]).toMatchObject({ ready: 12, totalCost: 100000 });
    expect(f.state.losses[0].cost).toBe(3000);
    expect(f.state.deliveries[0].lines[0]).toMatchObject({
      sold: 85,
      returned: 12,
      damaged: 3,
    });
  });
  it("AC-05 partial results do not classify unknown goods as sold", () => {
    const f = fixture(),
      d = f.deliver();
    f.reconcile(d, 50, 20, 0, 30, 100000);
    expect(deliveryStatus(f.state.deliveries[0])).toBe("Sebagian");
    expect(remainingQty(f.state.deliveries[0].lines[0])).toBe(30);
    expect(outletDue(f.state, f.outlet)).toBe(10000);
    expect(() => f.reconcile(d, 31, 0, 0, 0, 0)).toThrow("Jumlah barang");
    expect(f.state.sales[0].qty).toBe(50);
  });
  it("AC-06 prepaid receipt creates cash once, later FIFO allocation creates no cash", () => {
    const f = fixture(),
      d = f.deliver();
    f.post({
      type: "receipt",
      date,
      outletId: f.outlet,
      accountId: f.cash,
      amount: 100000,
      note: "",
    });
    expect(receiptFree(f.state, f.state.receipts[0].id)).toBe(100000);
    const before = cashTotal(f.state);
    f.reconcile(d, 55, 45, 0, 0, 0);
    expect(cashTotal(f.state)).toBe(before);
    expect(outletDue(f.state, f.outlet)).toBe(21000);
    expect(receiptFree(f.state, f.state.receipts[0].id)).toBe(0);
  });
  it("AC-06 exact Rp120000 tagihan / Rp100000 receipt leaves Rp20000", () => {
    const f = fixture(),
      lot = f.produce();
    const d = f.post({
      type: "delivery",
      outletId: f.outlet,
      lines: [{ lotId: lot, qty: 100, price: 1200 }],
      note: "",
    }).sourceId;
    f.post({
      type: "receipt",
      date,
      outletId: f.outlet,
      accountId: f.cash,
      amount: 100000,
      note: "",
    });
    f.reconcile(d, 100, 0, 0, 0, 0);
    expect(outletDue(f.state, f.outlet)).toBe(20000);
  });
  it("AC-07/08 snapshots survive catalogue edits and returns keep original cost", () => {
    const f = fixture(),
      d = f.deliver();
    f.post({
      type: "product",
      id: f.product,
      name: "Tahu Bakso",
      unit: "pcs",
      price: 9000,
      active: true,
    });
    f.reconcile(d);
    expect(f.state.sales[0]).toMatchObject({ price: 2200, cost: 85000 });
    expect(f.state.lots[0].totalCost).toBe(100000);
    expect(f.state.losses[0].cost).toBe(3000);
  });
  it("rejects duplicate reconciliation lines and unverified/expired returns", () => {
    const f = fixture(),
      d = f.deliver(),
      lineId = f.state.deliveries[0].lines[0].id;
    const c = {
      type: "reconcile",
      date,
      deliveryId: d,
      salesDate: monday,
      receiptDate: date,
      lines: [
        {
          lineId,
          sold: 80,
          returned: 20,
          damaged: 0,
          remaining: 0,
          saleable: false,
        },
      ],
      receipt: 0,
      note: "",
    };
    expect(() => f.post(c)).toThrow("layak jual");
    expect(() => f.post({ ...c, lines: [c.lines[0], c.lines[0]] })).toThrow(
      "duplikat",
    );
  });
  it("allocations never cross outlets or overpay a sale", () => {
    const f = fixture(),
      d = f.deliver();
    f.reconcile(d, 100, 0, 0, 0, 0);
    const other = f.post({
      type: "outlet",
      name: "Lapak lain",
      contact: "",
      schedule: "",
      prices: {},
    }).sourceId;
    f.post({
      type: "receipt",
      outletId: other,
      accountId: f.cash,
      amount: 100000,
      note: "",
    });
    expect(() =>
      f.post({
        type: "allocate",
        receiptId: f.state.receipts[0].id,
        saleId: f.state.sales[0].id,
        amount: 100,
      }),
    ).toThrow("lapak yang sama");
  });
  it("exact residual costing never loses a Rupiah across partial sales", () => {
    const f = fixture(),
      lot = f.produce(3, 100);
    for (let i = 0; i < 3; i++)
      f.post({
        type: "directSale",
        customer: "Uji",
        amountReceived: 0,
        lines: [{ lotId: lot, qty: 1, price: 100 }],
        date: monday,
      });
    expect(f.state.sales.map((s) => s.cost)).toEqual([33, 34, 33]);
    expect(sum(f.state.sales.map((s) => s.cost))).toBe(100);
  });
});
describe("PRD acceptance: cash, savings, debt and authorization", () => {
  it("AC-09 internal savings transfer preserves cash/profit", () => {
    const f = fixture();
    f.post({
      type: "transfer",
      fromId: f.cash,
      toId: f.savings,
      amount: 300000,
      note: "",
    });
    expect(balance(f.state, f.cash)).toBe(700000);
    expect(balance(f.state, f.savings)).toBe(300000);
    expect(cashTotal(f.state)).toBe(1000000);
    expect(report(f.state, { from: monday, to: date }).profit).toBe(0);
  });
  it("AC-10 virtual pocket does not duplicate cash or physical savings", () => {
    const f = fixture();
    f.post({
      type: "pocket",
      accountId: f.cash,
      name: "Cadangan",
      amount: 300000,
      target: 0,
      protected: true,
    });
    expect(cashTotal(f.state)).toBe(1000000);
    expect(priority(f.state, date).budget).toBe(700000);
    f.post({
      type: "transfer",
      fromId: f.cash,
      toId: f.savings,
      amount: 100000,
      note: "",
    });
    f.post({
      type: "pocket",
      accountId: f.savings,
      name: "Darurat",
      amount: 100000,
      target: 0,
      protected: true,
    });
    expect(savingsTotal(f.state)).toBe(400000);
    expect(cashTotal(f.state)).toBe(1000000);
  });
  function addDebt(
    f: ReturnType<typeof fixture>,
    overrides: Record<string, unknown> = {},
  ) {
    return f.post({
      type: "debt",
      creditor: "Kreditur uji",
      principal: 500000,
      interest: 20000,
      fees: 0,
      dueDate: date,
      minimum: 400000,
      operatingImpact: 80,
      risk: 60,
      interestFactor: 40,
      commitment: 100,
      criticalReason: "",
      allowExtra: false,
      terms: "Bunga telah diakui sebelum cutover",
      ...overrides,
    }).sourceId;
  }
  it("AC-11 principal + accrued interest payment is not a second expense", () => {
    const f = fixture(),
      debt = addDebt(f);
    f.post({
      type: "debtPayment",
      debtId: debt,
      accountId: f.cash,
      principal: 400000,
      interest: 20000,
      fees: 0,
    });
    expect(cashTotal(f.state)).toBe(580000);
    expect(f.state.debts[0]).toMatchObject({
      principal: 100000,
      interest: 0,
      minimum: 0,
    });
    expect(report(f.state, { from: monday, to: date }).profit).toBe(0);
  });
  it("AC-12 insufficient funds expose Rp200000 shortfall without payment", () => {
    const f = fixture();
    f.post({
      type: "pocket",
      accountId: f.cash,
      name: "Terpisah",
      amount: 300000,
      target: 0,
      protected: true,
    });
    addDebt(f, { minimum: 500000, principal: 500000, interest: 0 });
    addDebt(f, { minimum: 400000, principal: 400000, interest: 0 });
    const before = structuredClone(f.state),
      p = priority(f.state, date);
    expect(p.budget).toBe(700000);
    expect(p.minimum).toBe(900000);
    expect(p.shortfall).toBe(200000);
    expect(sum(p.rows.map((r) => r.suggested))).toBe(700000);
    expect(f.state).toEqual(before);
  });
  it("AC-13 weighted score is 80 and missing fields remain provisional", () => {
    const f = fixture();
    addDebt(f);
    expect(priority(f.state, date).rows[0]).toMatchObject({
      score: 80,
      label: "Kritis",
      tier: 0,
    });
    addDebt(f, {
      dueDate: "",
      operatingImpact: null,
      risk: null,
      interestFactor: null,
      commitment: null,
    });
    const unknown = priority(f.state, date).rows.find((r) => r.missing.length)!;
    expect(unknown.missing).toHaveLength(5);
    expect(unknown.maxScore).toBe(100);
    expect(unknown.label).toBe("Perlu konfirmasi");
  });
  it("AC-14 idempotent retry posts once and mismatched key is rejected", () => {
    const f = fixture(),
      command = {
        type: "cash",
        date: monday,
        key: randomUUID(),
        accountId: f.cash,
        amount: 10000,
        category: "expense",
        description: "Biaya uji",
      };
    const first = f.post(command);
    const second = f.post(command);
    expect(second.duplicate).toBe(true);
    expect(second.sourceId).toBe(first.sourceId);
    expect(balance(f.state, f.cash)).toBe(990000);
    expect(() => f.post({ ...command, amount: 20000 })).toThrow("data berbeda");
  });
  it("AC-14 failure after material mutation is rolled back by immutable command", () => {
    const f = fixture();
    f.post({
      type: "openingMaterial",
      materialId: f.material,
      qty: "5",
      value: 100000,
      reason: "Uji",
    });
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "production",
        inputs: [{ materialId: f.material, qty: "1" }],
        outputs: [
          { productId: f.product, qty: 10, cost: 999, expiresOn: date },
        ],
        directCost: 0,
        estimated: false,
        note: "",
      }),
    ).toThrow("alokasi");
    expect(f.state).toEqual(before);
  });
  it("AC-15 locked periods reject posting and owner unlock requires reason", () => {
    const f = fixture();
    f.post({ type: "period", status: "locked", reason: "Sudah dicek" });
    expect(() =>
      f.post(
        {
          type: "cash",
          accountId: f.cash,
          amount: 1,
          category: "expense",
          description: "Uji",
        },
        { ...actor, role: "operator" },
      ),
    ).toThrow("dikunci");
    expect(() =>
      f.post(
        { type: "period", status: "unlock", reason: "Uji" },
        { ...actor, role: "operator" },
      ),
    ).toThrow("pemilik");
    f.post({
      type: "period",
      status: "unlock",
      reason: "Koreksi terverifikasi",
    });
    f.post({
      type: "cash",
      accountId: f.cash,
      amount: 1,
      category: "expense",
      description: "Uji",
    });
    expect(f.state.audit.at(-2)?.reason).toBe("Koreksi terverifikasi");
  });
  it("AC-16 another business cannot access or mutate state", () => {
    const f = fixture();
    expect(() =>
      f.post(
        { type: "material", name: "Uji", unit: "pcs" },
        { ...actor, businessId: randomUUID() },
      ),
    ).toThrow("Akses usaha");
  });
  it("AC-17 open deliveries mark reports provisional", () => {
    const f = fixture();
    f.deliver();
    expect(report(f.state, { from: monday, to: date }).provisional).toBe(true);
    expect(report(f.state, { from: monday, to: date }).revenue).toBe(0);
  });
  it("AC-18 date/outlet filters and CSV preserve numeric values and guard formulas", () => {
    const f = fixture(),
      d = f.deliver();
    f.reconcile(d);
    expect(report(f.state, { from: date, to: date }).sales).toHaveLength(0);
    expect(
      report(f.state, { from: monday, to: date, outletId: randomUUID() }).sales,
    ).toHaveLength(0);
    const csv = toCsv(
      ["tanggal", "nilai", "catatan"],
      [
        [monday, 187000, "=1+1"],
        [date, -20000, "Baris, uji"],
      ],
    );
    expect(csv).toContain('"187000"');
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('"-20000"');
    expect(() => parseFilter({ from: date, to: monday }, date)).toThrow(
      "rentang",
    );
  });
  it("AC-20 protected pocket funding is counted once; realization removes the plan", () => {
    const f = fixture();
    f.post({
      type: "pocket",
      accountId: f.cash,
      name: "Modal",
      amount: 300000,
      target: 0,
      protected: true,
    });
    const plan = f.post({
      type: "plan",
      name: "Produksi",
      amount: 400000,
      category: "production",
      mandatory: true,
      debtId: "",
      pocketId: f.state.pockets[0].id,
      date,
    }).sourceId;
    expect(priority(f.state, date).budget).toBe(600000);
    f.post({
      type: "pocket",
      id: f.state.pockets[0].id,
      accountId: f.cash,
      name: "Modal",
      amount: 0,
      target: 0,
      protected: true,
    });
    f.post({
      type: "purchase",
      date,
      planId: plan,
      accountId: f.cash,
      supplier: "Pemasok rencana",
      credit: false,
      dueDate: "",
      lines: [{ materialId: f.material, qty: "5", amount: 400000 }],
    });
    expect(priority(f.state, date).operating).toBe(0);
    expect(priority(f.state, date).budget).toBe(600000);
    expect(f.state.materials[0].value).toBe(400000);
    expect(report(f.state, { from: monday, to: date }).expense).toBe(0);
  });
  it("does not double reserve overlapping production buffer and production plans", () => {
    const f = fixture();
    f.post({
      type: "rules",
      businessName: "Uji",
      weights: [30, 30, 20, 10, 10],
      horizon: 7,
      productionReserve: 500000,
      directSales: true,
    });
    f.post({
      type: "plan",
      date,
      name: "Produksi",
      amount: 300000,
      category: "production",
      mandatory: true,
      debtId: "",
      pocketId: "",
    });
    expect(priority(f.state, date).operating).toBe(500000);
  });
  it("cash correction is an audited compensating entry and cannot be repeated", () => {
    const f = fixture(),
      op = f.post({
        type: "cash",
        accountId: f.cash,
        amount: 10000,
        category: "expense",
        description: "Salah catat",
      }).sourceId;
    f.post({
      type: "reverseCash",
      date,
      sourceId: op,
      reason: "Nominal salah",
    });
    expect(cashTotal(f.state)).toBe(1000000);
    expect(f.state.ledger).toHaveLength(3);
    expect(report(f.state, { from: monday, to: date }).expense).toBe(0);
    expect(() =>
      f.post({ type: "reverseCash", sourceId: op, reason: "Ulang" }),
    ).toThrow("belum dibalik");
  });
  it("a transfer cannot drain allocated cash or use the same account", () => {
    const f = fixture();
    f.post({
      type: "pocket",
      accountId: f.cash,
      name: "Modal",
      amount: 900000,
      target: 0,
      protected: true,
    });
    expect(() =>
      f.post({
        type: "transfer",
        fromId: f.cash,
        toId: f.savings,
        amount: 200000,
        note: "",
      }),
    ).toThrow("Saldo bebas");
    expect(() =>
      f.post({
        type: "transfer",
        fromId: f.cash,
        toId: f.cash,
        amount: 1,
        note: "",
      }),
    ).toThrow("berbeda");
  });
});
