import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { execute } from "@/lib/domain/engine";
import { emptyState, type Actor } from "@/lib/domain/types";
import {
  balance,
  cashTotal,
  savingsTotal,
  reserved,
  protectedTotal,
} from "@/lib/domain/finance";
import { today, addDays } from "@/lib/formatting";
import {
  accountArchiveReason,
  settlementAccount,
} from "@/features/savings/service";

function fixture() {
  const actor: Actor = {
    id: randomUUID(),
    businessId: randomUUID(),
    role: "owner",
  };
  let state = emptyState(actor.businessId);
  const command = (c: Record<string, unknown>) => ({
    date: today(),
    key: randomUUID(),
    ...c,
  });
  const post = (c: Record<string, unknown>) => {
    const r = execute(state, command(c), actor);
    state = r.state;
    return r.sourceId;
  };
  const account = (name: string, kind = "cash", opening = 0) =>
    post({ type: "account", name, kind, opening, protected: false });
  const from = account("DANA SETORAN", "cash", 220000),
    to = account("TABUNGAN", "savings", 19500),
    empty = account("Rekening kosong", "bank");
  const policy = (accountId: string, archived: boolean) =>
    post({
      type: "accountPolicy",
      accountId,
      archived,
      protected: false,
      reason: archived ? "Hapus akun kosong" : "Pulihkan akun",
    });
  const pocket = (accountId = from) =>
    post({
      type: "pocket",
      name: "Dana darurat",
      accountId,
      amount: 10000,
      target: 100000,
      protected: true,
    });
  return {
    actor,
    command,
    post,
    account,
    from,
    to,
    empty,
    policy,
    pocket,
    get state() {
      return state;
    },
  };
}
describe("pengelolaan akun dan tabungan", () => {
  it("mengubah jenis/nama tanpa mengulang saldo atau transaksi dan menyimpan audit sebelum/sesudah", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    f.post({
      type: "account",
      id: f.to,
      name: "Bank keluarga",
      kind: "bank",
      protected: false,
      opening: 0,
    });
    expect(cashTotal(f.state)).toBe(239500);
    expect(balance(f.state, f.to)).toBe(19500);
    expect(savingsTotal(f.state)).toBe(0);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.operations.at(-1)?.accountChange).toMatchObject({
      accountId: f.to,
      before: { name: "TABUNGAN", kind: "savings" },
      after: { name: "Bank keluarga", kind: "bank" },
    });
    f.post({
      type: "account",
      id: f.to,
      name: "Tabungan keluarga",
      kind: "savings",
      protected: true,
      opening: 0,
    });
    expect(savingsTotal(f.state)).toBe(19500);
    expect(protectedTotal(f.state)).toBe(19500);
    const unchanged = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "account",
        id: f.to,
        name: "Tabungan keluarga",
        kind: "bank",
        protected: false,
        opening: 1,
      }),
    ).toThrow("saldo awal lagi");
    expect(f.state).toEqual(unchanged);
  });
  it("akun setoran tetap menjadi pilihan utama setelah diganti namanya", () => {
    const f = fixture();
    // Older records do not yet have a stable settlement marker.
    delete f.state.accounts.find((a) => a.id === f.from)!.isSettlement;
    expect(settlementAccount(f.state)?.id).toBe(f.from);
    f.post({
      type: "account",
      id: f.from,
      name: "Kas harian",
      kind: "cash",
      opening: 0,
      protected: false,
    });
    expect(settlementAccount(f.state)?.id).toBe(f.from);
  });
  it("menolak nama duplikat baru tetapi tetap mengizinkan koreksi jenis pada duplikat lama", () => {
    const f = fixture();
    expect(() => f.account("  tabungan  ")).toThrow(
      "Nama akun sudah digunakan",
    );
    f.state.accounts.find((a) => a.id === f.empty)!.name = "TABUNGAN";
    f.post({
      type: "account",
      id: f.empty,
      name: "TABUNGAN",
      kind: "savings",
      opening: 0,
      protected: false,
    });
    expect(f.state.accounts.find((a) => a.id === f.empty)?.kind).toBe(
      "savings",
    );
    expect(() =>
      f.post({
        type: "account",
        id: f.empty,
        name: "Dana   Setoran",
        kind: "cash",
        opening: 0,
        protected: false,
      }),
    ).toThrow("Nama akun sudah digunakan");
  });
  it("menolak menghapus akun berisi uang tanpa mengubah ledger, saldo, atau sumbernya", () => {
    const f = fixture(),
      before = structuredClone(f.state);
    expect(
      accountArchiveReason(
        f.state,
        f.state.accounts.find((a) => a.id === f.to),
      ),
    ).toContain("Saldo akun harus Rp0");
    expect(() => f.policy(f.to, true)).toThrow("Saldo akun harus Rp0");
    expect(f.state).toEqual(before);
    expect(accountArchiveReason(f.state, undefined)).toBe(
      "Akun tidak ditemukan.",
    );
  });
  it("transfer penuh lalu hapus mempertahankan transaksi historis dan pemulihan tidak mengulang saldo", () => {
    const f = fixture();
    f.post({ type: "transfer", fromId: f.to, toId: f.from, amount: 19500 });
    const before = structuredClone(f.state);
    f.policy(f.to, true);
    expect(f.state.accounts).toHaveLength(3);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.accounts.find((a) => a.id === f.to)?.archived).toBe(true);
    expect(cashTotal(f.state)).toBe(239500);
    expect(() =>
      f.post({
        type: "cash",
        accountId: f.to,
        category: "capital",
        amount: 500,
        description: "Dana masuk",
      }),
    ).toThrow("Akun sudah dihapus");
    expect(() =>
      f.post({ type: "transfer", fromId: f.from, toId: f.to, amount: 500 }),
    ).toThrow("Akun sudah dihapus");
    expect(() => f.pocket(f.to)).toThrow("Pulihkan akun sumber");
    f.policy(f.to, false);
    expect(f.state.ledger).toEqual(before.ledger);
    f.post({ type: "transfer", fromId: f.from, toId: f.to, amount: 500 });
    expect(balance(f.state, f.to)).toBe(500);
    expect(cashTotal(f.state)).toBe(239500);
  });
  it("pemulihan menolak nama yang dipakai ulang, dan nama arsip bisa dikoreksi terlebih dahulu", () => {
    const f = fixture();
    f.policy(f.empty, true);
    f.account("Rekening kosong");
    expect(() => f.policy(f.empty, false)).toThrow("Nama akun sudah dipakai");
    f.post({
      type: "account",
      id: f.empty,
      name: "Rekening lama",
      kind: "bank",
      opening: 0,
      protected: false,
    });
    expect(f.state.accounts.find((a) => a.id === f.empty)?.archived).toBe(true);
    f.policy(f.empty, false);
    expect(f.state.accounts.find((a) => a.id === f.empty)?.archived).toBe(
      false,
    );
  });
  it("pos tidak menghitung dana tabungan dua kali dan penghapusan hanya melepas alokasi", () => {
    const f = fixture(),
      id = f.pocket(f.to),
      before = structuredClone(f.state),
      p = f.state.pockets.find((p) => p.id === id)!;
    expect(savingsTotal(f.state)).toBe(19500);
    f.post({
      type: "pocket",
      ...p,
      amount: 0,
      expectedAmount: 10000,
      archived: true,
      reason: "Lepas alokasi",
    });
    expect(reserved(f.state, f.to)).toBe(0);
    expect(cashTotal(f.state)).toBe(cashTotal(before));
    expect(savingsTotal(f.state)).toBe(19500);
    expect(f.state.ledger).toEqual(before.ledger);
    expect(f.state.pockets.find((p) => p.id === id)).toMatchObject({
      archived: true,
      amount: 0,
    });
    expect(f.state.operations.at(-1)?.pocketChange).toMatchObject({
      before: { amount: 10000 },
      after: { amount: 0, archived: true },
    });
    const archived = f.state.pockets.find((p) => p.id === id)!;
    expect(() =>
      f.post({ type: "pocket", ...archived, amount: 10000 }),
    ).toThrow("Pulihkan sebelum");
    expect(() =>
      f.post({ type: "pocket", ...archived, archived: false, amount: 10000 }),
    ).toThrow("dimulai dari Rp0");
    f.post({ type: "pocket", ...archived, archived: false, amount: 0 });
    f.post({
      type: "pocket",
      ...f.state.pockets.find((p) => p.id === id)!,
      amount: 5000,
    });
    expect(reserved(f.state, f.to)).toBe(5000);
  });
  it("penghapusan pos memeriksa jumlah terbaru dan bisa melepas dana di akun terlindungi", () => {
    const f = fixture(),
      id = f.pocket(),
      p = f.state.pockets.find((p) => p.id === id)!;
    f.post({
      type: "accountPolicy",
      accountId: f.from,
      protected: true,
      reason: "Lindungi dana",
    });
    const before = structuredClone(f.state);
    expect(() =>
      f.post({
        type: "pocket",
        ...p,
        archived: true,
        amount: 0,
        expectedAmount: 0,
        reason: "Hapus pos",
      }),
    ).toThrow("Alokasi pos berubah");
    expect(f.state).toEqual(before);
    f.post({
      type: "pocket",
      ...p,
      archived: true,
      amount: 0,
      expectedAmount: 10000,
      reason: "Hapus pos",
    });
    expect(f.state.accounts.find((a) => a.id === f.from)?.protected).toBe(true);
    expect(protectedTotal(f.state)).toBe(220000);
    expect(f.state.ledger).toEqual(before.ledger);
  });
  it("akun dengan pos aktif Rp0 harus menyelesaikan pos terlebih dahulu", () => {
    const f = fixture(),
      id = f.post({
        type: "pocket",
        name: "Pos kosong",
        accountId: f.empty,
        amount: 0,
        target: 0,
        protected: false,
      });
    expect(() => f.policy(f.empty, true)).toThrow("pos tabungan");
    f.post({
      type: "pocket",
      ...f.state.pockets.find((p) => p.id === id)!,
      archived: true,
      amount: 0,
      expectedAmount: 0,
      reason: "Hapus pos kosong",
    });
    f.policy(f.empty, true);
    expect(f.state.accounts.find((a) => a.id === f.empty)?.archived).toBe(true);
  });
  it("pengelolaan khusus pemilik, tidak lintas usaha, tanggal dikunci, dan idempoten", () => {
    const f = fixture(),
      c = f.command({
        type: "accountPolicy",
        accountId: f.empty,
        archived: true,
        protected: false,
        reason: "Hapus akun kosong",
      });
    expect(() => execute(f.state, c, { ...f.actor, role: "operator" })).toThrow(
      "pemilik",
    );
    expect(() =>
      execute(f.state, c, { ...f.actor, businessId: randomUUID() }),
    ).toThrow("Akses usaha ditolak");
    const r = execute(f.state, c, f.actor);
    expect(execute(r.state, c, f.actor)).toMatchObject({
      duplicate: true,
      state: r.state,
    });
    const locked = structuredClone(f.state);
    locked.periods.push({
      id: randomUUID(),
      date: today(),
      status: "locked",
      reason: "Penutupan hari uji",
    });
    expect(() => execute(locked, c, f.actor)).toThrow("dikunci");
    expect(() => f.post({ ...c, date: addDays(today(), 1) })).toThrow(
      "masa depan",
    );
  });
});
