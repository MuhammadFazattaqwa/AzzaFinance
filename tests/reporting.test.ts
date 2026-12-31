import { describe, it, expect } from "vitest";
import {
  recurringReport,
  recurringReportCsv,
} from "@/features/reporting/recurring-report";
import {
  salesReportCsv,
  salesReportRows,
} from "@/features/reporting/sales-report";
import {
  applicableFilter,
  privateReport,
  report,
  toCsv,
} from "@/features/reporting/service";
import { balance } from "@/lib/domain/finance";
import { reportFixture } from "./helpers/reporting";

describe("laporan penjualan dan tanggungan", () => {
  it("harga setoran historis tetap setelah master berubah dan tidak digunakan sebagai HPP", () => {
    const f = reportFixture();
    f.sale();
    f.post({
      type: "product",
      id: f.productId,
      name: "Tahu Bakso",
      unit: "Biji",
      price: 3000,
    });
    const before = structuredClone(f.state),
      r = report(f.state, { from: f.start, to: f.end });
    expect(salesReportRows(f.state, r.sales)[0]).toMatchObject({
      price: 2200,
      amount: 22000,
      cost: 10000,
      outlet: "Pelanggan: Bu Sari",
    });
    const csv = salesReportCsv(f.state, r.sales);
    expect(csv.headers).toContain("harga_setoran_per_unit_rp");
    expect(csv.headers).not.toContain("hpp_rp");
    expect(csv.headers).not.toContain("status_biaya");
    expect(csv.rows[0]).toEqual([
      f.start,
      "Pelanggan: Bu Sari",
      "Tahu Bakso",
      10,
      "Biji",
      2200,
      22000,
      f.state.sales[0].source,
    ]);
    expect(f.state).toEqual(before);
  });
  it("tanggal bayar dan kewajiban terpisah, status periode lama tidak memakai pembayaran sesudahnya", () => {
    const f = reportFixture();
    f.pay("motor", 20000);
    f.pay("motor", 21000, f.middle);
    const before = structuredClone(f.state),
      past = recurringReport(f.state, { from: f.start, to: f.start });
    expect(past.payments).toHaveLength(1);
    expect(
      past.schedule.find((r) => r.ruleId === f.rule("motor").id),
    ).toMatchObject({
      paid: 20000,
      remaining: 21000,
      status: "Terbayar sebagian",
    });
    const next = recurringReport(f.state, { from: f.middle, to: f.middle });
    expect(next.totalPaid).toBe(21000);
    expect(next.payments[0]).toMatchObject({
      date: f.middle,
      chargeDate: f.start,
      amount: 21000,
    });
    const complete = recurringReport(f.state, { from: f.start, to: f.middle });
    expect(
      complete.schedule.find(
        (r) => r.ruleId === f.rule("motor").id && r.date === f.start,
      ),
    ).toMatchObject({ paid: 41000, remaining: 0, status: "Terbayar" });
    expect(f.state).toEqual(before);
  });
  it("BELANJA melebihi anggaran tercatat penuh tanpa sisa negatif atau mengurangi hari berikutnya", () => {
    const f = reportFixture();
    f.pay("belanja", 66000);
    const r = recurringReport(f.state, { from: f.start, to: f.middle });
    expect(r.cashPaid).toBe(66000);
    expect(r.totalPaid).toBe(66000);
    expect(
      r.schedule.find(
        (r) => r.ruleId === f.rule("belanja").id && r.date === f.start,
      ),
    ).toMatchObject({
      amount: 50000,
      paid: 66000,
      remaining: 0,
      status: "Terbayar",
    });
    expect(
      r.schedule.find(
        (r) => r.ruleId === f.rule("belanja").id && r.date === f.middle,
      ),
    ).toMatchObject({ amount: 50000, paid: 0, remaining: 50000 });
  });
  it("potongan Mama Titik dan cicilan terkait utang muncul masing-masing sekali tanpa kas keluar kedua", () => {
    const f = reportFixture(),
      mama = f.rule("mama-titik");
    f.post({
      type: "openingReceivable",
      outletId: mama.outletId,
      amount: 223500,
      reason: "Tagihan pengujian",
    });
    f.post({
      type: "receipt",
      outletId: mama.outletId,
      accountId: f.accountId,
      amount: 223500,
      receiptBasis: "gross",
      autoAllocate: true,
      deduction: { ruleId: mama.id, chargeDate: f.start, amount: 50000 },
    });
    f.pay("motor", 41000);
    const r = recurringReport(f.state, { from: f.start, to: f.start });
    expect(r.cashPaid).toBe(41000);
    expect(r.offsetPaid).toBe(50000);
    expect(r.totalPaid).toBe(91000);
    expect(r.payments).toHaveLength(2);
    expect(f.state.debtPayments).toHaveLength(2);
    expect(r.payments.find((p) => p.ruleId === mama.id)).toMatchObject({
      funding: "Mama Titik",
      methodLabel: "Potongan setoran",
      amount: 50000,
    });
    expect(balance(f.state, f.accountId)).toBe(5000000 + 173500 - 41000);
    expect(f.state.ledger.filter((l) => l.amount < 0)).toHaveLength(1);
  });
  it("tidak masuk dan libur tetap terlihat dengan nominal nol, pembayaran belum terjadi tidak dibuat", () => {
    const f = reportFixture();
    f.post({ type: "attendance", ruleId: f.rule("emy").id, status: "absent" });
    f.post({
      type: "holiday",
      from: f.middle,
      to: f.middle,
      reason: "Libur usaha",
      skippedRuleIds: [f.rule("arisan").id],
    });
    const r = recurringReport(f.state, { from: f.start, to: f.middle });
    expect(r.payments).toHaveLength(0);
    expect(
      r.schedule.find(
        (r) => r.ruleId === f.rule("emy").id && r.date === f.start,
      ),
    ).toMatchObject({
      amount: 0,
      paid: 0,
      remaining: 0,
      status: "Tidak masuk",
    });
    expect(
      r.schedule.find(
        (r) => r.ruleId === f.rule("arisan").id && r.date === f.middle,
      ),
    ).toMatchObject({ amount: 0, remaining: 0, status: "Ditiadakan (libur)" });
    expect(
      r.schedule.find(
        (r) => r.ruleId === f.rule("arisan").id && r.date === f.start,
      )?.amount,
    ).toBe(110000);
    expect(r.attendanceUnknown).toBe(1);
  });
  it("nama dan nominal snapshot bertahan setelah ketetapan diubah atau dilunasi", () => {
    const f = reportFixture();
    f.pay("motor", 41000);
    f.post({
      ...f.rule("motor"),
      type: "recurringRule",
      name: "Motor baru",
      amount: 60000,
    });
    f.post({
      type: "recurringSettle",
      ruleId: f.rule("motor").id,
      date: f.end,
      reason: "Dikonfirmasi lunas",
    });
    const r = recurringReport(f.state, { from: f.start, to: f.end });
    expect(r.payments[0]).toMatchObject({
      name: "CICILAN KREDIT MOTOR",
      amount: 41000,
    });
    expect(
      r.schedule.find((r) => r.ruleId === f.rule("motor").id),
    ).toMatchObject({
      name: "CICILAN KREDIT MOTOR",
      amount: 41000,
      paid: 41000,
      remaining: 0,
      status: "Terbayar",
    });
  });
  it("CSV mengikuti nama, metode, status dan periode yang sama dengan tabel", () => {
    const f = reportFixture();
    f.pay("belanja", 66000);
    f.pay("motor", 20000, f.middle);
    const payments = recurringReportCsv(
      f.state,
      { from: f.start, to: f.end },
      "payments",
      "BELANJA",
    );
    expect(payments.rows).toHaveLength(1);
    expect(payments.rows[0].slice(0, 4)).toEqual([
      f.start,
      "BELANJA",
      f.start,
      66000,
    ]);
    const schedule = recurringReportCsv(
      f.state,
      { from: f.start, to: f.start },
      "schedule",
      "belum dibayar",
    );
    expect(schedule.rows.length).toBeGreaterThan(0);
    expect(schedule.rows.every((r) => r[5] === "Belum dibayar")).toBe(true);
    expect(
      recurringReportCsv(f.state, { from: f.end, to: f.end }, "payments").rows,
    ).toHaveLength(0);
    expect(toCsv(payments.headers, payments.rows)).not.toContain("hpp");
  });
  it("laporan tanggungan khusus pemilik dan filter lapak, produk, akun tidak menghilangkan potongan", () => {
    expect(privateReport("recurring")).toBe(true);
    expect(privateReport("sales")).toBe(false);
    const f = {
      from: "2026-12-01",
      to: "2026-12-31",
      outletId: "outlet",
      productId: "product",
      accountId: "account",
    };
    expect(applicableFilter("recurring", f)).toEqual({
      from: f.from,
      to: f.to,
      outletId: undefined,
      productId: undefined,
      accountId: undefined,
    });
  });
});
