import { randomUUID } from "node:crypto";
import type { State, Actor, RecurringPayment } from "@/lib/domain/types";
import { assert } from "@/lib/domain/errors";
import { paidFor, dueOn } from "./schedule";
import { ensureDebtLink, postLinkedDebt } from "./debt-link";
import { skippedOnHoliday } from "@/features/holidays/service";
import { isActualBelanja } from "./actual-belanja";
type Input = {
  ruleId: string;
  chargeDate: string;
  amount: number;
  accountId?: string;
  classification?: "unclassified" | "expense" | "withdrawal";
  confirmDate: boolean;
  note: string;
};
type CashPost = (
  s: State,
  source: string,
  date: string,
  accountId: string,
  amount: number,
  category: string,
  description: string,
) => void;
export function postRecurringPayment(
  s: State,
  source: string,
  date: string,
  input: Input,
  actor: Actor,
  cash: CashPost,
  expectedOutlet?: string,
) {
  const rule = s.recurringRules.find((r) => r.id === input.ruleId);
  assert(rule, "Tanggungan tidak ditemukan.");
  assert(
    !skippedOnHoliday(s, rule.id, input.chargeDate),
    "Tanggungan tanggal ini ditiadakan karena libur. Ubah pengaturan libur sebelum membayar.",
  );
  ensureDebtLink(s, rule, source);
  assert(
    input.chargeDate <= date,
    "Tanggal kewajiban tidak boleh sesudah tanggal pembayaran.",
  );
  assert(
    input.chargeDate >= rule.effectiveFrom,
    "Kewajiban mendahului tanggal berlaku ketetapan.",
  );
  assert(
    !rule.settledOn || input.chargeDate <= rule.settledOn,
    "Tanggungan sudah ditandai lunas pada periode ini.",
  );
  const existing = s.recurringCharges.find(
    (c) => c.ruleId === rule.id && c.date === input.chargeDate,
  );
  assert(
    existing || dueOn(rule, input.chargeDate) || input.confirmDate,
    "Jadwal belum ditentukan atau tanggal bukan jadwal. Pemilik perlu mengonfirmasi tanggal kewajiban secara eksplisit.",
  );
  if (rule.attendanceRequired) {
    const attendance = s.attendance.find(
      (a) => a.ruleId === rule.id && a.date === input.chargeDate,
    );
    assert(
      attendance?.status === "present",
      "Bayaran Emy hanya dapat dicatat setelah kehadiran hari tersebut dinyatakan hadir. Tidak masuk = Rp0.",
    );
  }
  if (expectedOutlet) {
    assert(
      rule.method === "outlet_offset" && rule.outletId === expectedOutlet,
      "Potongan harus berasal dari tanggungan yang terhubung ke toko ini.",
    );
    assert(
      input.classification === "unclassified",
      "Klasifikasi potongan hanya ditinjau pemilik.",
    );
  } else
    assert(
      actor.role === "owner",
      "Pembayaran tanggungan hanya dapat dicatat pemilik.",
    );
  const charge = existing ?? {
    id: randomUUID(),
    ruleId: rule.id,
    date: input.chargeDate,
    name: rule.name,
    amount: Math.min(
      rule.amount,
      rule.debtId &&
        s.debts.find((d) => d.id === rule.debtId)?.balanceKnown !== false
        ? s.debts.find((d) => d.id === rule.debtId)!.principal +
            s.debts.find((d) => d.id === rule.debtId)!.interest +
            s.debts.find((d) => d.id === rule.debtId)!.fees
        : rule.amount,
    ),
    method: rule.method,
  };
  const exceeds =
    input.amount > charge.amount - paidFor(s, rule.id, input.chargeDate);
  if (exceeds && isActualBelanja(rule))
    assert(
      s.actualBelanjaPayments,
      "Jalankan migrasi 10 untuk membayar BELANJA sesuai nominal aktual di atas anggaran.",
    );
  assert(
    !exceeds || isActualBelanja(rule),
    "Pembayaran/potongan melebihi sisa tanggungan tanggal ini.",
  );
  if (!existing) s.recurringCharges.push(charge);
  if (rule.method === "cash") {
    assert(!expectedOutlet && input.accountId, "Pilih akun pembayaran kas.");
    cash(
      s,
      source,
      date,
      input.accountId,
      -input.amount,
      "recurring_payment",
      `Tanggungan · ${rule.name}`,
    );
  } else {
    assert(
      rule.outletId && s.outlets.some((o) => o.id === rule.outletId),
      "Hubungkan tanggungan Mama Titik ke toko sebelum mencatat potongan.",
    );
    assert(
      !input.accountId,
      "Potongan setoran tidak menggunakan akun kas keluar.",
    );
  }
  const payment: RecurringPayment = {
    id: randomUUID(),
    source,
    chargeId: charge.id,
    ruleId: rule.id,
    date,
    amount: input.amount,
    method: rule.method,
    accountId: rule.method === "cash" ? input.accountId! : "",
    outletId: rule.method === "outlet_offset" ? rule.outletId : "",
    classification: rule.debtId
      ? "unclassified"
      : rule.code === "owner-20261229-emy"
        ? "expense"
        : (input.classification ?? "unclassified"),
    note: input.note,
  };
  postLinkedDebt(s, rule, payment, source);
  s.recurringPayments.push(payment);
  for (const plan of s.plans.filter(
    (p) =>
      p.status === "planned" &&
      p.recurringRuleId === rule.id &&
      p.date === input.chargeDate,
  )) {
    if (paidFor(s, rule.id, input.chargeDate) >= plan.amount) {
      plan.status = "realized";
      plan.realizationId = source;
    }
  }
  if (rule.method === "outlet_offset")
    s.offsets.push({
      id: randomUUID(),
      source,
      paymentId: payment.id,
      date,
      outletId: rule.outletId,
      amount: input.amount,
    });
  return payment;
}
