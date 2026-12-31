import { describe, it, expect } from "vitest";
import { businessDayFixture } from "./helpers/business-day";
import {
  businessDayReport,
  businessDayCsv,
} from "@/features/reporting/business-day-report";
import { balance } from "@/lib/domain/finance";
import { reportView, privateReport } from "@/features/reporting/service";
import { addDays } from "@/lib/formatting";

describe("omzet dan laba menurut hari pengiriman", () => {
  it("setoran terlambat mengisi kiriman asal dan tidak memindahkan uang masuk atau membuat omzet kedua", () => {
    const f = businessDayFixture();
    f.buy();
    const delivery = f.ship();
    f.reconcile(delivery);
    const original = businessDayReport(f.state, { from: f.day, to: f.day });
    expect(original.days[0]).toMatchObject({
      revenue: 220000,
      received: 0,
      receivable: 220000,
      materialCost: 100000,
      profit: 120000,
    });
    f.receive(220000);
    const before = structuredClone(f.state);
    const updated = businessDayReport(f.state, { from: f.day, to: f.day });
    expect(updated.days[0]).toMatchObject({
      revenue: 220000,
      received: 220000,
      receivable: 0,
      profit: 120000,
      incoming: 0,
    });
    expect(updated.days[0].payments[0]).toMatchObject({
      date: f.late,
      amount: 220000,
    });
    const late = businessDayReport(f.state, { from: f.late, to: f.late });
    expect(late.days[0]).toMatchObject({
      revenue: 0,
      received: 0,
      incoming: 220000,
      profit: 0,
    });
    expect(f.state).toEqual(before);
  });
  it("rekonsiliasi sesudah hari pengiriman memakai hari kiriman walau tanggal penjualan yang dicatat berbeda", () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship(), 220000, f.late, f.next);
    expect(businessDayReport(f.state, { from: f.day, to: f.day }).revenue).toBe(
      220000,
    );
    expect(
      businessDayReport(f.state, { from: f.next, to: f.next }).revenue,
    ).toBe(0);
    expect(f.state.sales[0].date).toBe(f.next);
  });
  it("satu setoran dibagi tepat ke beberapa tanggal dan tidak ditempel seluruhnya pada setiap kiriman", () => {
    const f = businessDayFixture();
    f.buy();
    f.buy(f.day, 80000);
    f.reconcile(f.ship(f.day, 50));
    f.reconcile(f.ship(f.next, 50), 0, f.late, f.next);
    f.receive(165000);
    const r = businessDayReport(f.state, { from: f.day, to: f.next });
    expect(r.days[0]).toMatchObject({
      revenue: 110000,
      received: 110000,
      receivable: 0,
      materialCost: 100000,
    });
    expect(r.days[1]).toMatchObject({
      revenue: 110000,
      received: 55000,
      receivable: 55000,
      materialCost: 80000,
    });
    expect(r.received).toBe(165000);
    expect(r.profit).toBe(40000);
  });
  it("biaya bahan kemarin dan operasi hari kiriman mengurangi laba, cicilan dan transfer tetap terpisah", () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship());
    f.post({
      type: "cash",
      date: f.day,
      category: "expense",
      accountId: f.accountId,
      amount: 20000,
      description: "Transportasi produksi",
    });
    f.post({ type: "recurringImport" });
    const motor = f.state.recurringRules.find((r) =>
      r.code.endsWith("-motor"),
    )!;
    f.post({
      type: "recurringPay",
      date: f.day,
      ruleId: motor.id,
      chargeDate: f.day,
      amount: 41000,
      accountId: f.accountId,
    });
    const savings = f.post({
      type: "account",
      name: "Tabungan",
      kind: "savings",
      opening: 0,
      protected: false,
    });
    f.post({
      type: "transfer",
      date: f.day,
      fromId: f.accountId,
      toId: savings,
      amount: 10000,
    });
    const d = businessDayReport(f.state, { from: f.day, to: f.day }).days[0];
    expect(d).toMatchObject({
      materialCost: 100000,
      operatingCost: 20000,
      debtPaid: 41000,
      profit: 100000,
      outgoing: 61000,
    });
    expect(
      businessDayReport(f.state, { from: f.before, to: f.before }).days[0],
    ).toMatchObject({ materialCashPaid: 100000, outgoing: 100000 });
  });
  it("belanja kredit dihitung sekali untuk kiriman besok, pelunasannya hanya mengubah kas di tanggal bayar", () => {
    const f = businessDayFixture(),
      purchase = f.buy(f.before, 100000, true);
    f.reconcile(f.ship());
    const debt = f.state.debts.find((d) => d.source === purchase)!;
    f.post({
      type: "debtPayment",
      date: f.late,
      debtId: debt.id,
      accountId: f.accountId,
      amount: 100000,
    });
    expect(
      businessDayReport(f.state, { from: f.day, to: f.day }).days[0],
    ).toMatchObject({
      materialCost: 100000,
      profit: 120000,
      materialCashPaid: 0,
    });
    expect(
      businessDayReport(f.state, { from: f.before, to: f.before }).days[0],
    ).toMatchObject({ purchasesToday: 100000, materialCashPaid: 0 });
    expect(
      businessDayReport(f.state, { from: f.late, to: f.late }).days[0],
    ).toMatchObject({
      revenue: 0,
      profit: 0,
      debtPaid: 100000,
      materialCashPaid: 100000,
      outgoing: 100000,
    });
  });
  it("stok awal dan saldo awal tidak dianggap belanja atau biaya nol, sehingga laba tanpa data bahan tetap kosong", () => {
    const f = businessDayFixture();
    f.reconcile(f.ship());
    const r = businessDayReport(f.state, { from: f.day, to: f.day });
    expect(r.profit).toBeNull();
    expect(r.missingMaterialDays).toBe(1);
    expect(r.days[0]).toMatchObject({
      revenue: 220000,
      materialCostKnown: false,
      profit: null,
      status: "Belanja bahan belum tercatat",
    });
    expect(businessDayCsv(f.state, { from: f.day, to: f.day }).rows[0][8]).toBe(
      "",
    );
  });
  it("kas setoran belum dialokasikan tidak menambah kiriman secara sembarang", () => {
    const f = businessDayFixture();
    f.buy();
    f.ship();
    f.post({
      type: "receipt",
      date: f.late,
      outletId: f.outletId,
      accountId: f.accountId,
      amount: 100000,
    });
    const r = businessDayReport(f.state, { from: f.day, to: f.late });
    expect(r.received).toBe(0);
    expect(r.unallocated).toBe(100000);
    expect(r.days[0].pending).toBe(1);
    expect(r.provisional).toBe(true);
  });
  it("penjualan langsung tetap berdasarkan hari transaksi dan tidak terhapus saat laporan memakai pengiriman", () => {
    const f = businessDayFixture();
    f.buy();
    f.post({
      type: "directSale",
      date: f.day,
      customer: "Bu Sari",
      accountId: f.accountId,
      amountReceived: 22000,
      lines: [{ lotId: f.lotId, qty: 10, price: 2200 }],
    });
    expect(
      businessDayReport(f.state, { from: f.day, to: f.day }).days[0],
    ).toMatchObject({
      revenue: 22000,
      received: 22000,
      incoming: 22000,
      profit: -78000,
    });
  });
  it("bayaran Emy masuk biaya operasional sekali dan tetap terpisah dari pembelian bahan", () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship());
    f.post({ type: "recurringImport" });
    const emy = f.state.recurringRules.find((r) => r.code.endsWith("-emy"))!;
    f.post({
      type: "attendance",
      date: f.day,
      ruleId: emy.id,
      status: "present",
    });
    f.post({
      type: "recurringPay",
      date: f.day,
      ruleId: emy.id,
      chargeDate: f.day,
      amount: 60000,
      accountId: f.accountId,
    });
    expect(
      businessDayReport(f.state, { from: f.day, to: f.day }).days[0],
    ).toMatchObject({
      operatingCost: 60000,
      materialCost: 100000,
      profit: 60000,
      outgoing: 60000,
    });
  });
  it("potongan Mama Titik melunasi kiriman asal tanpa memotong laba atau kas keluar lagi", () => {
    const f = businessDayFixture();
    f.buy();
    f.post({ type: "recurringImport" });
    const mama = f.state.recurringRules.find((r) =>
      r.code.endsWith("-mama-titik"),
    )!;
    const delivery = f.post({
      type: "delivery",
      date: f.day,
      outletId: mama.outletId,
      lines: [{ lotId: f.lotId, qty: 100, price: 2200 }],
    });
    f.post({
      type: "reconcile",
      date: f.late,
      deliveryId: delivery,
      salesDate: f.day,
      receiptDate: f.late,
      receipt: 220000,
      receiptBasis: "gross",
      accountId: f.accountId,
      lines: f.state.deliveries
        .find((d) => d.id === delivery)!
        .lines.map((l) => ({
          lineId: l.id,
          sold: 100,
          returned: 0,
          damaged: 0,
          remaining: 0,
        })),
      deduction: { ruleId: mama.id, chargeDate: f.late, amount: 50000 },
    });
    expect(
      businessDayReport(f.state, { from: f.day, to: f.day }).days[0],
    ).toMatchObject({
      revenue: 220000,
      received: 170000,
      deducted: 50000,
      receivable: 0,
      profit: 120000,
    });
    expect(
      businessDayReport(f.state, { from: f.late, to: f.late }).days[0],
    ).toMatchObject({
      debtPaid: 50000,
      incoming: 170000,
      outgoing: 0,
      profit: 0,
    });
  });
  it("CSV setoran memperlihatkan kedua tanggal dan laporan kas harian mengikuti tanggal yang benar", () => {
    const f = businessDayFixture();
    f.buy();
    f.reconcile(f.ship());
    f.receive(220000);
    const csv = businessDayCsv(
      f.state,
      { from: f.day, to: f.day },
      "receipts",
      "tri",
    );
    expect(csv.rows[0].slice(0, 4)).toEqual([
      f.day,
      f.late,
      "MBAK TRI",
      220000,
    ]);
    const cash = businessDayCsv(
      f.state,
      { from: f.before, to: f.before },
      "cash",
    );
    expect(cash.rows[0].slice(0, 3)).toEqual([f.before, 100000, 100000]);
    expect(balance(f.state, f.accountId)).toBe(5120000);
  });
  it("laporan harian khusus pemilik dan validasi membatasi tanggal yang tidak sah", () => {
    const f = businessDayFixture();
    expect(privateReport("daily")).toBe(true);
    expect(reportView(undefined, "owner")).toBe("daily");
    expect(reportView("profit", "owner")).toBe("daily");
    expect(reportView(undefined, "operator")).toBe("sales");
    expect(() =>
      businessDayReport(f.state, { from: f.late, to: f.before }),
    ).toThrow();
    expect(() =>
      businessDayReport(f.state, { from: "2026-02-30", to: f.late }),
    ).toThrow();
    expect(() =>
      businessDayReport(f.state, {
        from: f.before,
        to: addDays(f.before, 367),
      }),
    ).toThrow();
  });
});
