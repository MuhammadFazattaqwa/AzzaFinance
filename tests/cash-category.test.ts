import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { cashCategory } from "@/lib/domain/cash-category";
import { balance, cashFlow } from "@/lib/domain/finance";
import { report } from "@/features/reporting/service";
import { businessDayReport } from "@/features/reporting/business-day-report";
import { today } from "@/lib/formatting";
import { businessDayFixture } from "./helpers/business-day";

function fixture() {
  const f = businessDayFixture();
  f.buy();
  f.reconcile(f.ship());
  const source = f.post({
    type: "cash",
    date: f.day,
    category: "withdrawal",
    accountId: f.accountId,
    amount: 10000,
    description: "Bayar Tahlilan",
  });
  const command = {
    type: "reverseCash",
    key: randomUUID(),
    date: today(),
    sourceId: source,
    reclassifyTo: "expense",
    expectedCategory: "withdrawal",
    reason: "Iuran tahlilan diakui sebagai biaya usaha oleh pemilik",
  };
  return { f, source, command };
}
describe("koreksi kategori kas dengan riwayat tanpa transaksi kas baru", () => {
  it("memindahkan penarikan menjadi biaya pada tanggal asal dengan kas masuk/keluar dan ledger tetap", () => {
    const { f, source, command } = fixture(),
      before = structuredClone(f.state),
      r = execute(f.state, command, f.actor);
    expect(r.state.ledger).toEqual(before.ledger);
    expect(balance(r.state, f.accountId)).toBe(balance(before, f.accountId));
    expect(cashFlow(r.state.ledger)).toEqual(cashFlow(before.ledger));
    expect(
      businessDayReport(r.state, { from: f.day, to: f.day }).days[0],
    ).toMatchObject({ operatingCost: 10000, profit: 110000 });
    expect(
      report(r.state, { from: f.day, to: f.day }).ledger.find(
        (e) => e.source === source,
      )?.category,
    ).toBe("expense");
    expect(r.state.operations.at(-1)?.cashCategoryChange).toMatchObject({
      sourceId: source,
      date: f.day,
      fromCategory: "withdrawal",
      toCategory: "expense",
    });
    expect(r.state.audit.at(-1)).toMatchObject({
      action: "cashCategory",
      reason: command.reason,
    });
    expect(
      r.state.operations.find((o) => o.id === source)?.reversedBy,
    ).toBeUndefined();
    expect(execute(r.state, command, f.actor)).toMatchObject({
      duplicate: true,
      state: r.state,
    });
  });
  it("dapat dikoreksi kembali dengan audit baru dan menolak permintaan basi", () => {
    const { f, command } = fixture(),
      r = execute(f.state, command, f.actor);
    expect(() =>
      execute(r.state, { ...command, key: randomUUID() }, f.actor),
    ).toThrow("Kategori transaksi berubah");
    const back = execute(
      r.state,
      {
        ...command,
        key: randomUUID(),
        reclassifyTo: "withdrawal",
        expectedCategory: "expense",
      },
      f.actor,
    );
    expect(
      businessDayReport(back.state, { from: f.day, to: f.day }).days[0]
        .operatingCost,
    ).toBe(0);
    expect(back.state.ledger).toEqual(f.state.ledger);
  });
  it("pemilik, tanggal terkunci dan jenis transaksi tetap diperiksa", () => {
    const { f, command } = fixture();
    expect(() =>
      execute(f.state, command, { ...f.actor, role: "operator" }),
    ).toThrow("pemilik");
    expect(() =>
      execute(f.state, command, { ...f.actor, businessId: randomUUID() }),
    ).toThrow("Akses usaha ditolak");
    const locked = structuredClone(f.state);
    locked.periods.push({
      id: randomUUID(),
      date: f.day,
      status: "locked",
      reason: "Tutup buku",
    });
    expect(() => execute(locked, command, f.actor)).toThrow("dikunci");
    const capital = f.state.operations.find((o) => o.type === "account")!;
    expect(() =>
      execute(f.state, { ...command, sourceId: capital.id }, f.actor),
    ).toThrow("Koreksi mandiri");
  });
  it("transaksi yang dibalik tidak dapat dikoreksi dan pembalikan sesudah koreksi mengikuti kategori efektif", () => {
    const { f, command, source } = fixture(),
      r = execute(f.state, command, f.actor);
    const reversed = execute(
      r.state,
      {
        type: "reverseCash",
        date: f.day,
        key: randomUUID(),
        sourceId: source,
        reason: "Pembatalan pengeluaran",
      },
      f.actor,
    );
    const entries = reversed.state.ledger.filter(
      (e) =>
        e.source === source ||
        e.reversalOf === f.state.ledger.find((e) => e.source === source)!.id,
    );
    expect(entries.map((e) => cashCategory(reversed.state, e))).toEqual([
      "expense",
      "expense",
    ]);
    expect(
      businessDayReport(reversed.state, { from: f.day, to: f.day }).days[0]
        .operatingCost,
    ).toBe(0);
    expect(() =>
      execute(
        reversed.state,
        {
          ...command,
          key: randomUUID(),
          expectedCategory: "expense",
          reclassifyTo: "withdrawal",
        },
        f.actor,
      ),
    ).toThrow("belum dibalik");
  });
});
