import type { Account, State } from "@/lib/domain/types";
import { balance } from "@/lib/domain/finance";
export const accountKinds = {
  cash: "Kas tunai",
  bank: "Rekening bank",
  savings: "Tabungan",
};
export const accountName = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLocaleUpperCase("id");
export function settlementAccount(s: State) {
  return (
    s.accounts.find((a) => !a.archived && a.isSettlement) ??
    s.accounts.find(
      (a) => !a.archived && accountName(a.name) === "DANA SETORAN",
    )
  );
}
export function accountArchiveReason(s: State, account?: Account) {
  if (!account) return "Akun tidak ditemukan.";
  if (balance(s, account.id) !== 0)
    return "Saldo akun harus Rp0. Pindahkan saldo ke akun lain melalui Transfer terlebih dahulu.";
  if (s.pockets.some((p) => p.accountId === account.id && !p.archived))
    return "Hapus semua pos tabungan yang memakai akun ini terlebih dahulu.";
  return "";
}
