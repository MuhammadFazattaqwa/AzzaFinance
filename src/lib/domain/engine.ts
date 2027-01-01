import { randomUUID, createHash } from "node:crypto";
import { commandSchema, type Command } from "./validation";
import type { State, Actor, Lot, Operation } from "./types";
import {
  balance,
  reserved,
  exact,
  round,
  sum,
  saleDue,
  receiptFree,
  receiptNet,
  remainingQty,
  priority,
} from "./finance";
import { today } from "../formatting";
import { calculateEstimate } from "@/features/production/estimate";
import { assert, DomainError } from "./errors";
import { ownerPolicy } from "@/features/recurring/policy";
import { postRecurringPayment } from "@/features/recurring/posting";
import {
  preserveSchedule,
  validateSchedule,
} from "@/features/recurring/change";
import { ownerSchedules } from "@/features/recurring/owner-schedules";
import { canChangeStart } from "@/features/recurring/schedule";
import {
  ensureDebtLink,
  syncRecurringDebts,
} from "@/features/recurring/debt-link";
import { allocateOffsets } from "./offsets";
import {
  openingMaterialCorrection,
  openingRecoveryInput,
  openingHistoryMatches,
} from "@/features/materials/opening-correction";
import { normalizedCatalogName } from "@/features/production/owner-catalog";
import { countMaterialUse } from "@/features/materials/replenishment";
import { canCorrectProductUnit } from "./product-units";
import { readyStockIssues } from "./ready-stock";
import { takeReadyStock, assertReturnStock } from "./product-stock";
import { allocateProductStock } from "./product-selection";
import { validateProductionTargets } from "@/features/production/targets";
import { correctDelivery } from "@/features/distribution/posting";
import { postOrder, cancelOrder } from "@/features/orders/posting";
import {
  validateOrderFulfillment,
  orderSales,
} from "@/features/orders/service";
import { postHoliday, cancelHoliday } from "@/features/holidays/posting";
import { skippedOnHoliday } from "@/features/holidays/service";
import { cashCategory } from "./cash-category";
import { accountArchiveReason, accountName } from "@/features/savings/service";
import { nextDayReturnDate } from "@/features/settlements/return-policy";
import { legacyReturnRecovery } from "@/features/settlements/legacy-returns";
import { productionStockCorrection } from "@/features/production/stock-correction";
import {
  settlementCash,
  reusableReceiptOffsets,
} from "@/features/settlements/outlet-deduction";

export { assert, DomainError } from "./errors";
function find<T extends { id: string }>(items: T[], id: string) {
  const item = items.find((x) => x.id === id);
  assert(item, "Data referensi tidak ditemukan dalam usaha ini.");
  return item;
}
const ownerTypes = new Set([
  "deliveryCorrection",
  "holiday",
  "holidayCancel",
  "account",
  "openingMaterial",
  "openingStock",
  "openingReceivable",
  "pocket",
  "debt",
  "debtPayment",
  "rules",
  "priority",
  "period",
  "reverseCash",
  "plan",
  "cancelPlan",
  "accountPolicy",
  "recurringImport",
  "recurringOwnerSchedule",
  "recurringDebtSync",
  "debtBalanceSet",
  "recurringRule",
  "recurringSettle",
  "attendance",
  "recurringPay",
]);
const uid = () => randomUUID();
function checkDate(s: State, date: string) {
  assert(date <= today(), "Tanggal posting tidak boleh di masa depan.");
  assert(
    !s.periods.some((p) => p.date === date && p.status === "locked"),
    `Periode ${date} dikunci. Pemilik perlu membuka periode dengan alasan.`,
  );
}
function ledger(
  s: State,
  source: string,
  date: string,
  accountId: string,
  amount: number,
  category: string,
  description: string,
) {
  const account = find(s.accounts, accountId);
  assert(
    !account.archived,
    "Akun sudah dihapus dari daftar aktif. Pulihkan atau pilih akun lain.",
  );
  assert(Number.isSafeInteger(amount), "Nominal di luar batas aman.");
  if (amount < 0) {
    assert(
      !account.protected,
      "Akun terlindungi. Pemilik perlu mengubah kebijakan akun sebelum menggunakan dana.",
    );
    assert(
      balance(s, accountId) + amount >= reserved(s, accountId),
      "Saldo bebas tidak mencukupi. Lepaskan alokasi pos terlebih dahulu.",
    );
  }
  s.ledger.push({
    id: uid(),
    source,
    date,
    accountId,
    amount,
    category,
    description,
  });
}
function consumeLotCost(lot: Lot, qty: number) {
  // Cumulative rounding assigns the final residual to the final unit: total
  // COGS + losses can never exceed the original exact integer lot cost.
  const cumulative = round(
    exact(lot.totalCost)
      .mul(lot.disposed + qty)
      .div(lot.qty),
  );
  const cost = cumulative - lot.disposedCost;
  lot.disposed += qty;
  lot.disposedCost = cumulative;
  return cost;
}
function receive(
  s: State,
  source: string,
  date: string,
  outletId: string,
  accountId: string,
  amount: number,
  note: string,
  grossAmount?: number,
) {
  find(s.outlets, outletId);
  ledger(
    s,
    source,
    date,
    accountId,
    amount,
    "receipt",
    `Setoran · ${find(s.outlets, outletId).name}`,
  );
  const receipt: State["receipts"][number] = {
    id: uid(),
    source,
    date,
    outletId,
    accountId,
    amount,
    note,
    ...(grossAmount !== undefined ? { grossAmount } : {}),
  };
  s.receipts.push(receipt);
  return receipt;
}
function allocate(s: State, receiptId: string, saleId: string, amount: number) {
  const r = find(s.receipts, receiptId),
    sale = find(s.sales, saleId);
  assert(
    r.outletId === sale.outletId,
    "Setoran hanya dapat dialokasikan ke tagihan lapak yang sama.",
  );
  assert(
    amount <= receiptFree(s, r.id) && amount <= saleDue(s, sale.id),
    "Alokasi melebihi setoran bebas atau sisa tagihan.",
  );
  s.allocations.push({ id: uid(), receiptId, saleId, amount });
}
function allocateOutlet(s: State, outletId: string) {
  allocateOffsets(s, outletId);
  for (const r of s.receipts
    .filter((r) => r.outletId === outletId)
    .toSorted((a, b) => a.date.localeCompare(b.date)))
    for (const sale of s.sales
      .filter((x) => x.outletId === outletId)
      .toSorted((a, b) => a.date.localeCompare(b.date))) {
      const amount = Math.min(receiptFree(s, r.id), saleDue(s, sale.id));
      if (amount > 0) allocate(s, r.id, sale.id, amount);
    }
}
function realize(
  s: State,
  id: string | undefined,
  source: string,
  amount: number,
  debtId?: string,
) {
  if (!id) return;
  const p = find(s.plans, id);
  assert(
    !p.recurringRuleId,
    "Rencana ini terhubung ke tanggungan rutin. Gunakan pembayaran tanggungan agar kebutuhan yang sama tidak dicatat ulang.",
  );
  assert(p.status === "planned", "Rencana sudah direalisasi atau dibatalkan.");
  assert(
    p.amount === amount,
    "Nominal realisasi harus sama dengan rencana. Buat rencana terpisah untuk pembayaran sebagian.",
  );
  assert(
    debtId
      ? p.category === "debt" && p.debtId === debtId
      : p.category !== "debt",
    "Referensi realisasi tidak sesuai rencana.",
  );
  p.status = "realized";
  p.realizationId = source;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export function execute(
  previous: State,
  input: unknown,
  actor: Actor,
): { state: State; sourceId: string; duplicate: boolean } {
  assert(previous.businessId === actor.businessId, "Akses usaha ditolak.");
  const c = commandSchema.parse(input);
  const fingerprint = createHash("sha256").update(canonical(c)).digest("hex");
  if (ownerTypes.has(c.type))
    assert(
      actor.role === "owner",
      "Tindakan ini hanya tersedia untuk pemilik.",
    );
  const existing = previous.operations.find((o) => o.key === c.key);
  if (existing) {
    assert(
      existing.fingerprint === fingerprint,
      "Kunci pengiriman sudah dipakai untuk data berbeda.",
    );
    return { state: previous, sourceId: existing.id, duplicate: true };
  }
  const s = structuredClone(previous),
    source = uid(),
    timestamp = new Date().toISOString();
  let cashCategoryChange: Operation["cashCategoryChange"];
  if (["order", "orderCancel", "holiday", "holidayCancel"].includes(c.type))
    assert(
      Array.isArray(s.orders) && Array.isArray(s.holidays),
      "Jalankan migrasi pesanan dan hari libur sebelum memakai fitur ini.",
    );
  if (
    ![
      "period",
      "rules",
      "priority",
      "plan",
      "cancelPlan",
      "debt",
      "draft",
    ].includes(c.type)
  )
    checkDate(s, c.date);
  const reason = ("reason" in c ? c.reason : "note" in c ? c.note : "") ?? "";
  if (c.type === "delivery" || c.type === "directSale") {
    assert(
      !(c.productLines && c.lines.length),
      "Pilih produk gabungan atau rincian lot, jangan keduanya.",
    );
    if (c.productLines)
      c.lines = allocateProductStock(s, c.productLines, c.date);
    assert(c.lines.length > 0, "Pilih setidaknya satu produk.");
  }
  switch (c.type) {
    case "deliveryCorrection":
      assert(
        previous.deliveryEditing,
        "Pembaruan database diperlukan untuk mengubah pengiriman. Jalankan migrasi 9.",
      );
      correctDelivery(s, c);
      break;
    case "order":
      postOrder(s, c, source);
      break;
    case "orderCancel":
      cancelOrder(s, c);
      break;
    case "holiday":
      postHoliday(s, c, source);
      break;
    case "holidayCancel":
      cancelHoliday(s, c);
      break;
    case "recurringImport": {
      const normalized = (name: string) =>
        name.trim().toLocaleLowerCase("id").replace(/\s+/g, " ");
      let mama = s.outlets.find((o) => normalized(o.name) === "mama titik");
      if (!mama) {
        mama = {
          id: uid(),
          name: "Mama Titik",
          active: true,
          contact: "",
          schedule: "",
          prices: {},
        };
        s.outlets.push(mama);
      }
      for (const policy of ownerPolicy) {
        const code = `owner-20261229-${policy.code}`;
        if (s.recurringRules.some((r) => r.code === code)) continue;
        s.recurringRules.push({
          ...policy,
          id: uid(),
          code,
          effectiveFrom: c.date,
          anchorDate: "",
          status: "active",
          settledOn: "",
          outletId: policy.method === "outlet_offset" ? mama.id : "",
        });
      }
      syncRecurringDebts(s, source);
      break;
    }
    case "recurringDebtSync":
      syncRecurringDebts(s, source);
      break;
    case "debtBalanceSet": {
      const debt = find(s.debts, c.debtId);
      assert(
        debt.balanceKnown === false && debt.status !== "settled",
        "Saldo utang ini sudah dikonfirmasi atau utang sudah lunas.",
      );
      assert(
        c.principal + c.interest + c.fees > 0,
        "Isi sisa saldo utang saat ini.",
      );
      assert(
        !s.debtPayments.some((p) => p.debtId === debt.id && p.date > c.date),
        "Tanggal saldo mendahului pembayaran yang sudah tercatat.",
      );
      Object.assign(debt, {
        principal: c.principal,
        interest: c.interest,
        fees: c.fees,
        balanceKnown: true,
        balanceAsOf: c.date,
      });
      break;
    }
    case "recurringOwnerSchedule": {
      assert(
        !s.operations.some((o) => o.type === "recurringOwnerSchedule"),
        "Jadwal pemilik sudah diterapkan. Gunakan Atur ketetapan untuk perubahan berikutnya.",
      );
      for (const [code, schedule] of Object.entries(ownerSchedules)) {
        const rule = s.recurringRules.find(
          (r) => r.code === `owner-20261229-${code}`,
        );
        assert(rule, "Terapkan 17 ketetapan nominal terlebih dahulu.");
        if (rule.status === "settled") continue;
        const next = { ...rule, ...schedule };
        if (code === "faza" && c.fazaAnchor) {
          next.anchorDate = c.fazaAnchor;
          next.note =
            "Cadangkan Rp250.000 setiap 5 hari sesuai tanggal acuan pemilik.";
        }
        validateSchedule(next);
        preserveSchedule(s, rule, next, c.date);
        Object.assign(rule, next, { scheduleFrom: rule.scheduleFrom });
      }
      break;
    }
    case "recurringRule": {
      validateSchedule(c);
      if (c.method === "outlet_offset")
        assert(
          c.outletId && s.outlets.some((o) => o.id === c.outletId),
          "Pilih toko sumber potongan.",
        );
      assert(
        !c.attendanceRequired || c.frequency === "daily",
        "Kehadiran hanya berlaku untuk bayaran harian.",
      );
      const old = c.id ? find(s.recurringRules, c.id) : null;
      assert(
        !old?.debtId || !c.debtId || old.debtId === c.debtId,
        "Hubungan utang yang sudah tersimpan tidak dapat dipindahkan.",
      );
      if (c.debtId)
        assert(
          !c.ongoing,
          "Tanggungan berkelanjutan tidak ditautkan ke utang.",
        );
      if (
        old &&
        [
          "owner-20261229-emy",
          "owner-20261229-arisan",
          "owner-20261229-belanja",
        ].includes(old.code)
      )
        assert(
          c.ongoing,
          "Bayaran Emy, arisan, dan belanja harus tetap berkelanjutan.",
        );
      if (old?.code === "owner-20261229-emy")
        assert(
          c.attendanceRequired && c.frequency === "daily",
          "Bayaran Emy tetap harian dan mengikuti kehadiran.",
        );
      if (old?.code === "owner-20261229-belanja")
        assert(
          c.method === "cash" && !c.attendanceRequired && !c.debtId,
          "BELANJA memakai kas, tanpa kehadiran atau hubungan utang.",
        );
      if (old && old.effectiveFrom !== c.effectiveFrom) {
        assert(
          canChangeStart(s, old.id),
          "Tanggal mulai sudah digunakan dalam riwayat. Tanggal ini tidak dapat diubah; nominal dan jadwal berikutnya tetap bisa diatur.",
        );
        old.scheduleFrom = c.effectiveFrom;
      } else if (old) preserveSchedule(s, old, c, c.date);
      if (old && s.recurringCharges.some((charge) => charge.ruleId === old.id))
        assert(
          old.method === c.method && old.outletId === c.outletId,
          "Metode/toko yang sudah dipakai tidak dapat diubah. Buat ketetapan baru.",
        );
      const data = {
        ...(c.debtId ? { debtId: c.debtId } : {}),
        name: c.name,
        frequency: c.frequency,
        amount: c.amount,
        method: c.method,
        outletId: c.method === "outlet_offset" ? c.outletId : "",
        ongoing: c.ongoing,
        attendanceRequired: c.attendanceRequired,
        effectiveFrom: c.effectiveFrom,
        anchorDate: c.anchorDate,
        weekday: c.weekday,
        monthDay: c.monthDay,
        monthEnd: c.monthEnd,
        intervalDays: c.intervalDays,
        note: c.note,
      };
      if (old) Object.assign(old, data);
      else
        s.recurringRules.push({
          id: source,
          code: `custom-${source}`,
          ...data,
          status: "active",
          settledOn: "",
        });
      ensureDebtLink(s, old ?? s.recurringRules.at(-1)!, source);
      break;
    }
    case "recurringSettle": {
      const rule = find(s.recurringRules, c.ruleId);
      assert(
        !rule.ongoing,
        "Arisan, belanja, dan bayaran Emy adalah tanggungan berkelanjutan, bukan utang yang ditandai lunas keseluruhan.",
      );
      assert(rule.status === "active", "Tanggungan sudah ditandai lunas.");
      assert(
        !s.recurringCharges.some(
          (charge) =>
            charge.ruleId === rule.id &&
            !skippedOnHoliday(s, rule.id, charge.date) &&
            charge.amount >
              s.recurringPayments
                .filter((p) => p.chargeId === charge.id)
                .reduce((n, p) => n + p.amount, 0) &&
            !s.attendance.some(
              (a) =>
                a.ruleId === rule.id &&
                a.date === charge.date &&
                a.status === "absent",
            ),
        ),
        "Masih ada sisa pembayaran tercatat. Selesaikan sebelum menandai lunas.",
      );
      if (rule.debtId) {
        const debt = find(s.debts, rule.debtId);
        assert(
          debt.balanceKnown === false ||
            debt.principal + debt.interest + debt.fees === 0,
          "Sisa utang belum nol. Catat pembayaran terlebih dahulu.",
        );
        debt.status = "settled";
      }
      assert(
        c.date >= rule.effectiveFrom,
        "Tanggal lunas mendahului ketetapan.",
      );
      rule.status = "settled";
      rule.settledOn = c.date;
      rule.note = `${rule.note}\nLunas: ${c.reason}`;
      break;
    }
    case "attendance": {
      const rule = find(s.recurringRules, c.ruleId);
      assert(
        c.status !== "present" || !skippedOnHoliday(s, rule.id, c.date),
        "Bayaran hari ini ditiadakan karena libur. Ubah pilihan tanggungan libur sebelum mencatat hadir.",
      );
      assert(
        rule.attendanceRequired,
        "Tanggungan ini tidak memerlukan kehadiran.",
      );
      assert(
        c.date >= rule.effectiveFrom,
        "Kehadiran mendahului tanggal berlaku.",
      );
      const charge = s.recurringCharges.find(
        (charge) => charge.ruleId === rule.id && charge.date === c.date,
      );
      assert(
        c.status !== "absent" ||
          !charge ||
          !s.recurringPayments.some((p) => p.chargeId === charge.id),
        "Bayaran sudah dicatat. Koreksi pembayaran terlebih dahulu sebelum menandai tidak masuk.",
      );
      const old = s.attendance.find(
        (a) => a.ruleId === rule.id && a.date === c.date,
      );
      if (old) {
        old.status = c.status;
        old.note = c.note;
      } else
        s.attendance.push({
          id: source,
          ruleId: rule.id,
          date: c.date,
          status: c.status,
          note: c.note,
        });
      break;
    }
    case "recurringPay": {
      if (c.fromReceiptId) {
        const receipt = find(s.receipts, c.fromReceiptId),
          rule = find(s.recurringRules, c.ruleId);
        checkDate(s, receipt.date);
        assert(
          c.date >= receipt.date,
          "Tanggal pencatatan koreksi tidak boleh sebelum setoran asal.",
        );
        assert(
          rule.method === "outlet_offset" &&
            rule.outletId === receipt.outletId &&
            c.chargeDate === receipt.date &&
            !c.accountId,
          "Potongan harus sesuai toko dan tanggal setoran asal.",
        );
        assert(
          receipt.grossAmount === undefined &&
            !s.ledger.some((entry) => entry.receiptId === receipt.id),
          "Potongan untuk setoran ini sudah dicatat.",
        );
        assert(
          receiptNet(s, receipt.id) === c.expectedReceiptAmount &&
            receiptFree(s, receipt.id) === c.expectedReceiptFree,
          "Setoran atau alokasi berubah. Muat ulang sebelum mengoreksi potongan.",
        );
        assert(
          receiptFree(s, receipt.id) >= c.amount,
          "Bagian setoran sudah dialokasikan. Koreksi alokasi diperlukan sebelum potongan ini dapat diterapkan.",
        );
        const original = s.ledger.filter(
          (entry) =>
            entry.source === receipt.source &&
            entry.category === "receipt" &&
            entry.accountId === receipt.accountId,
        );
        assert(
          sum(original.map((entry) => entry.amount)) === receipt.amount,
          "Setoran tidak cocok dengan ledger asal. Periksa riwayat terlebih dahulu.",
        );
        const reusable = reusableReceiptOffsets(s, receipt.id, rule.id),
          reuseIds = c.existingOffsetIds ?? [];
        assert(
          new Set(reuseIds).size === reuseIds.length &&
            reuseIds.every((id) => reusable.some((offset) => offset.id === id)),
          "Potongan sebelumnya sudah terhubung ke setoran lain atau tidak sesuai sumbernya.",
        );
        const reused = sum(
          reusable
            .filter((offset) => reuseIds.includes(offset.id))
            .map((offset) => offset.amount),
        );
        assert(
          reused <= c.amount,
          "Potongan sebelumnya melebihi jumlah koreksi kas.",
        );
        if (c.amount > reused)
          postRecurringPayment(
            s,
            source,
            receipt.date,
            {
              ...c,
              amount: c.amount - reused,
              classification: "unclassified",
              confirmDate: false,
            },
            actor,
            ledger,
            receipt.outletId,
          );
        ledger(
          s,
          source,
          receipt.date,
          receipt.accountId,
          -c.amount,
          "receipt_adjustment",
          `Koreksi setoran sebelum potongan · ${rule.name}`,
        );
        s.ledger.at(-1)!.receiptId = receipt.id;
        if (reuseIds.length) s.ledger.at(-1)!.offsetIds = reuseIds;
        allocateOutlet(s, receipt.outletId);
        break;
      }
      const payment = postRecurringPayment(s, source, c.date, c, actor, ledger);
      if (payment.method === "outlet_offset")
        allocateOutlet(s, payment.outletId);
      break;
    }
    case "draft": {
      const estimate =
        c.kind === "productionEstimate" ? calculateEstimate(c.payload) : null;
      const payload = estimate
        ? {
            ...estimate.data,
            totals: {
              potential: estimate.potential,
              purchases: estimate.purchases,
              consumed: estimate.consumed,
              remaining: estimate.remaining,
              cost: estimate.cost,
              surplus: estimate.surplus,
              projected: estimate.projected,
            },
          }
        : c.payload;
      if (ownerTypes.has(c.kind))
        assert(
          actor.role === "owner",
          "Draf ini hanya tersedia untuk pemilik.",
        );
      if (c.id) {
        const d = find(s.drafts, c.id);
        assert(
          d.createdBy === actor.id &&
            d.role === actor.role &&
            d.kind === c.kind &&
            d.status === "draft",
          "Draf tidak tersedia untuk diubah.",
        );
        d.payload = payload;
        d.date = c.date;
      } else
        s.drafts.push({
          id: source,
          kind: c.kind,
          payload,
          createdBy: actor.id,
          role: actor.role,
          status: "draft",
          postedSource: "",
          date: c.date,
        });
      break;
    }
    case "accountPolicy": {
      const account = find(s.accounts, c.accountId);
      if (c.archived === true) {
        const reason = accountArchiveReason(s, account);
        assert(!reason, reason);
        account.archived = true;
      }
      if (c.archived === false) {
        assert(
          !s.accounts.some(
            (a) =>
              a.id !== account.id &&
              !a.archived &&
              accountName(a.name) === accountName(account.name),
          ),
          "Nama akun sudah dipakai. Ubah nama akun yang dihapus sebelum memulihkannya.",
        );
        account.archived = false;
        if (
          s.accounts.some(
            (a) => a.id !== account.id && !a.archived && a.isSettlement,
          )
        )
          account.isSettlement = false;
      }
      account.protected = c.protected;
      break;
    }
    case "product": {
      if (
        c.id &&
        (s.lots.some((l) => l.productId === c.id) ||
          s.orders?.some((order) =>
            order.lines.some((line) => line.productId === c.id),
          ))
      ) {
        assert(
          canCorrectProductUnit(find(s.products, c.id).unit, c.unit),
          "Satuan produk ini mengubah arti jumlah stok atau pesanan. Perbaikan label seperti 1 menjadi Biji atau pcs menjadi Biji diperbolehkan. Untuk perubahan isi satuan seperti Biji menjadi Paket, buat produk baru.",
        );
      }
      if (c.id)
        Object.assign(find(s.products, c.id), {
          name: c.name,
          unit: c.unit,
          price: c.price,
          active: c.active,
        });
      else
        s.products.push({
          id: source,
          name: c.name,
          unit: c.unit,
          price: c.price,
          active: c.active,
        });
      break;
    }
    case "templateMaterials": {
      assert(
        new Set(c.items.map((item) => normalizedCatalogName(item.name)))
          .size === c.items.length,
        "Nama bahan berulang. Gabungkan bahan yang sama sebelum menyimpan.",
      );
      for (const item of c.items) {
        const matches = s.materials.filter(
          (material) =>
            normalizedCatalogName(material.name) ===
            normalizedCatalogName(item.name),
        );
        assert(
          matches.length <= 1,
          `Nama ${item.name} ganda di master bahan. Periksa master terlebih dahulu.`,
        );
        if (matches.length) continue;
        s.materials.push({
          id: uid(),
          name: item.name,
          unit: item.unit,
          referencePrice: item.referencePrice,
          qty: "0",
          value: 0,
          active: true,
        });
      }
      break;
    }
    case "material": {
      const old = c.id ? find(s.materials, c.id) : undefined;
      if (old && old.unit !== c.unit)
        assert(
          old.qty === "0" &&
            old.value === 0 &&
            !s.movements.some(
              (m) => m.itemType === "material" && m.itemId === old.id,
            ) &&
            !s.purchases.some((p) =>
              p.lines.some((l) => l.materialId === old.id),
            ) &&
            !s.batches.some((b) =>
              b.inputs.some((l) => l.materialId === old.id),
            ),
          "Satuan bahan yang sudah dipakai tidak dapat diubah. Buat bahan baru untuk satuan berbeda.",
        );
      const fields = {
        name: c.name,
        unit: c.unit,
        ...(c.referencePrice !== undefined
          ? { referencePrice: c.referencePrice }
          : {}),
      };
      if (old) Object.assign(old, fields);
      else
        s.materials.push({
          id: source,
          ...fields,
          qty: "0",
          value: 0,
          active: true,
        });
      break;
    }
    case "outlet": {
      for (const productId of Object.keys(c.prices))
        find(s.products, productId);
      const values = {
        name: c.name,
        contact: c.contact,
        schedule: c.schedule,
        active: c.active,
        prices: c.prices,
      };
      if (c.id) Object.assign(find(s.outlets, c.id), values);
      else s.outlets.push({ id: source, ...values });
      break;
    }
    case "account": {
      const old = c.id ? find(s.accounts, c.id) : undefined;
      if (!old || accountName(old.name) !== accountName(c.name))
        assert(
          !s.accounts.some(
            (a) =>
              a.id !== c.id &&
              !a.archived &&
              accountName(a.name) === accountName(c.name),
          ),
          "Nama akun sudah digunakan. Beri nama yang berbeda agar mudah dipilih.",
        );
      if (old) {
        assert(
          c.opening === 0,
          "Mengubah akun tidak boleh memasukkan saldo awal lagi. Gunakan transaksi atau transfer untuk perubahan saldo.",
        );
        if (accountName(old.name) === "DANA SETORAN") old.isSettlement = true;
        Object.assign(old, {
          name: c.name,
          kind: c.kind,
          protected: c.protected,
        });
        break;
      }
      s.accounts.push({
        id: source,
        name: c.name,
        kind: c.kind,
        protected: c.protected,
        ...(accountName(c.name) === "DANA SETORAN" &&
        !s.accounts.some((a) => !a.archived && a.isSettlement)
          ? { isSettlement: true }
          : {}),
      });
      if (c.opening)
        s.ledger.push({
          id: uid(),
          source,
          date: c.date,
          accountId: source,
          amount: c.opening,
          category: "opening",
          description: "Saldo pembukaan — bukan pendapatan",
        });
      break;
    }
    case "openingMaterial": {
      const m = find(s.materials, c.materialId);
      assert(
        !(c.correctSourceId && c.recoverMissingHistory),
        "Pilih koreksi atau pemulihan riwayat.",
      );
      if (c.recoverMissingHistory) {
        assert(
          openingRecoveryInput(s, m.id),
          "Pemulihan hanya untuk stok bahan yang riwayatnya kosong dan belum dibeli/dipakai produksi.",
        );
        assert(
          c.expectedQty !== undefined &&
            c.expectedValue !== undefined &&
            exact(m.qty).eq(c.expectedQty) &&
            m.value === c.expectedValue,
          "Saldo berubah. Muat ulang sebelum memulihkan riwayat.",
        );
        assert(
          exact(c.qty).eq(m.qty) && c.value === m.value,
          "Pemulihan riwayat tidak boleh mengubah jumlah atau nilai stok.",
        );
        break;
      }
      if (c.correctSourceId) {
        const correction = openingMaterialCorrection(s, c.correctSourceId);
        assert(correction.eligible, correction.reason);
        assert(
          correction.material?.id === m.id,
          "Bahan koreksi tidak sesuai catatan stok awal.",
        );
        assert(
          c.expectedQty !== undefined && c.expectedValue !== undefined,
          "Muat ulang stok sebelum membuat koreksi.",
        );
        assert(
          exact(m.qty).eq(c.expectedQty) && m.value === c.expectedValue,
          "Stok sudah berubah. Muat ulang dan cek kembali koreksi Anda.",
        );
        assert(
          c.date >= correction.latestDate,
          "Tanggal koreksi tidak boleh sebelum stok awal atau koreksi terakhir.",
        );
        assert(
          !exact(m.qty).eq(c.qty) ||
            m.value !== c.value ||
            (c.openingDate !== undefined &&
              c.openingDate !== correction.effectiveDate),
          "Tidak ada perubahan jumlah atau nilai stok.",
        );
        if (c.openingDate) {
          checkDate(s, c.openingDate);
          for (const movement of s.movements.filter(
            (move) => move.itemType === "material" && move.itemId === m.id,
          ))
            checkDate(s, movement.date);
        }
        assert(
          exact(c.qty).gt(0) || c.value === 0,
          "Jumlah stok nol harus memiliki nilai persediaan Rp0.",
        );
        m.qty = exact(c.qty).toFixed();
        m.value = c.value;
        break;
      }
      assert(exact(c.qty).gt(0), "Kuantitas stok awal harus lebih dari nol.");
      assert(
        m.qty === "0" &&
          !s.movements.some(
            (movement) =>
              movement.itemType === "material" &&
              movement.itemId === m.id &&
              movement.from === "opening",
          ) &&
          !s.purchases.some((p) =>
            p.lines.some((l) => l.materialId === m.id),
          ) &&
          !s.batches.some((b) => b.inputs.some((l) => l.materialId === m.id)),
        openingRecoveryInput(s, m.id)
          ? "Saldo bahan masih ada, tetapi riwayatnya hilang. Gunakan Pulihkan riwayat stok awal."
          : "Saldo awal hanya sebelum bahan digunakan. Gunakan Koreksi pada catatan awal atau pembelian berikutnya.",
      );
      m.qty = c.qty;
      m.value = c.value;
      break;
    }
    case "openingStock": {
      assert(
        !(c.correctLotId && c.recoverReturnLotId),
        "Pilih koreksi jumlah atau pemulihan retur.",
      );
      if (c.recoverReturnLotId) {
        const detail = legacyReturnRecovery(s, c.recoverReturnLotId, c.date);
        assert(detail.eligible && detail.lot, detail.reason);
        const lot = detail.lot;
        assert(
          c.returnRecoveryStamp === detail.stamp,
          "Stok berubah. Muat ulang sebelum memulihkan retur lama.",
        );
        assert(
          c.productId === lot.productId &&
            c.qty === lot.qty &&
            c.value === lot.totalCost &&
            c.estimated === lot.estimated &&
            c.expiresOn === lot.expiresOn,
          "Pemulihan retur tidak boleh mengubah jumlah, biaya, produk, atau batas produksi.",
        );
        lot.returnedStock ??= [];
        for (const r of detail.records)
          lot.returnedStock.push({
            id: uid(),
            source: r.source,
            date: r.date,
            expiresOn: r.date,
            receivedQty: r.qty,
            qty: r.qty,
          });
        break;
      }
      if (c.correctLotId) {
        const detail = productionStockCorrection(s, c.correctLotId);
        assert(detail.eligible, detail.reason);
        const lot = detail.lot!;
        assert(
          lot.qty === c.expectedQty &&
            lot.ready === c.expectedReady &&
            lot.disposed === c.expectedDisposed &&
            lot.disposedCost === c.expectedDisposedCost &&
            detail.latestMovement?.id === c.expectedMovementId,
          "Stok produk berubah. Muat ulang lalu periksa kembali jumlah koreksi.",
        );
        assert(
          c.productId === lot.productId &&
            c.value === lot.totalCost &&
            c.estimated === lot.estimated &&
            c.expiresOn === lot.expiresOn,
          "Koreksi jumlah tidak boleh mengganti produk, biaya atau batas layak jual.",
        );
        assert(
          !s.movements.some(
            (move) => move.lotId === lot.id && move.date > c.date,
          ),
          "Tanggal koreksi tidak boleh mendahului riwayat stok terakhir.",
        );
        assert(
          c.qty >= detail.minimum,
          `Jumlah produksi minimal ${detail.minimum}, karena sebagian barang sudah keluar dari gudang.`,
        );
        assert(
          c.qty !== lot.qty,
          "Jumlah belum berubah. Isi jumlah produksi yang benar.",
        );
        lot.ready += c.qty - lot.qty;
        lot.qty = c.qty;
        break;
      }
      find(s.products, c.productId);
      assert(c.expiresOn >= c.date, "Masa layak jual sudah lewat.");
      s.lots.push({
        id: source,
        batchId: "",
        productId: c.productId,
        qty: c.qty,
        ready: c.qty,
        totalCost: c.value,
        disposed: 0,
        disposedCost: 0,
        estimated: c.estimated,
        expiresOn: c.expiresOn,
      });
      break;
    }
    case "openingReceivable": {
      find(s.outlets, c.outletId);
      s.sales.push({
        id: source,
        source,
        date: c.date,
        outletId: c.outletId,
        lotId: "",
        productId: "",
        qty: 0,
        price: 0,
        amount: c.amount,
        cost: 0,
        estimated: false,
      });
      break;
    }
    case "purchase": {
      if (c.dailyOnly)
        assert(
          c.lines.length > 0 && !c.materialCounts,
          "Belanja harian hanya mencatat bahan dibeli, tanpa pemeriksaan sisa stok.",
        );
      assert(
        c.lines.length > 0 || Boolean(c.materialCounts?.length),
        "Isi pembelian atau hasil pemeriksaan sisa bahan.",
      );
      if (c.materialCounts) {
        assert(
          new Set(c.materialCounts.map((item) => item.materialId)).size ===
            c.materialCounts.length,
          "Bahan pemeriksaan sisa tidak boleh ganda.",
        );
        for (const count of c.materialCounts) {
          const material = find(s.materials, count.materialId);
          assert(
            exact(material.qty).eq(count.expectedQty) &&
              material.value === count.expectedValue &&
              material.lastCountSource === count.expectedCountSource,
            `Stok ${material.name} berubah. Muat ulang sebelum menyimpan sisa.`,
          );
          assert(
            openingHistoryMatches(s, material.id),
            `Saldo dan riwayat ${material.name} tidak cocok. Periksa riwayat terlebih dahulu.`,
          );
          assert(
            (!material.lastCountedAt || c.date >= material.lastCountedAt) &&
              !s.movements.some(
                (move) =>
                  move.itemType === "material" &&
                  move.itemId === material.id &&
                  move.date > c.date,
              ),
            `Tanggal pengecekan ${material.name} tidak boleh mendahului riwayat stok terakhir.`,
          );
          const use = countMaterialUse(material, count.remainingQty);
          material.qty = use.remainingQty;
          material.value = use.remainingValue;
          material.lastCountedAt = c.date;
          material.lastCountSource = source;
        }
      }
      const total = sum(c.lines.map((l) => l.amount));
      const description = c.supplier
        ? `Pembelian bahan · ${c.supplier}`
        : `Pembelian bahan · #${source.slice(0, 8)}`;
      for (const line of c.lines) {
        const m = find(s.materials, line.materialId);
        if (!c.dailyOnly) {
          m.qty = exact(m.qty).plus(line.qty).toFixed();
          m.value += line.amount;
        }
      }
      if (c.lines.length)
        s.purchases.push({
          id: source,
          date: c.date,
          ...(c.supplier ? { supplier: c.supplier } : {}),
          lines: c.lines,
          total,
          credit: c.credit,
          ...(c.dailyOnly ? { dailyOnly: true } : {}),
        });
      if (c.credit && total > 0)
        s.debts.push({
          id: uid(),
          creditor: c.supplier || description,
          principal: total,
          interest: 0,
          fees: 0,
          dueDate: c.dueDate,
          minimum: 0,
          operatingImpact: null,
          risk: null,
          interestFactor: null,
          commitment: null,
          criticalReason: "",
          allowExtra: false,
          terms: "Pembelian kredit — ketentuan perlu dikonfirmasi",
          source,
        });
      else if (total > 0) {
        assert(c.accountId, "Pilih akun pembayaran.");
        ledger(s, source, c.date, c.accountId, -total, "purchase", description);
      }
      if (c.planId) {
        assert(
          !find(s.plans, c.planId).recurringRuleId,
          "Realisasikan rencana tanggungan melalui pembayaran tanggungan agar tidak dicatat dua kali.",
        );
        assert(
          find(s.plans, c.planId).category === "production",
          "Pembelian bahan hanya merealisasikan kebutuhan produksi.",
        );
        realize(s, c.planId, source, total);
      }
      break;
    }
    case "production": {
      assert(
        !c.targetStock || c.quantityOnly,
        "Target stok hanya tersedia untuk produksi berdasarkan jumlah.",
      );
      const targets = c.targetStock
        ? validateProductionTargets(s, c.outputs, c.date)
        : undefined;
      const actualOutputs = targets
        ? c.outputs
            .map((output, index) => ({
              ...output,
              qty: targets[index].producedQty,
            }))
            .filter((output) => output.qty > 0)
        : c.outputs;
      if (c.quantityOnly)
        assert(
          c.inputs.length === 0 &&
            c.directCost === 0 &&
            c.outputs.every(
              (output) => output.cost === undefined || output.cost === 0,
            ),
          "Produksi jumlah saja tidak memakai isian bahan atau biaya.",
        );
      else
        assert(
          c.inputs.length > 0 &&
            c.outputs.every((output) => output.cost !== undefined),
          "Lengkapi bahan dan alokasi biaya produksi.",
        );
      const inputs = c.inputs.map((line) => {
        const m = find(s.materials, line.materialId);
        assert(exact(m.qty).gte(line.qty), `Stok ${m.name} tidak mencukupi.`);
        const cost = exact(m.qty).eq(line.qty)
          ? m.value
          : round(exact(m.value).mul(line.qty).div(m.qty));
        m.qty = exact(m.qty).minus(line.qty).toFixed();
        m.value -= cost;
        return { ...line, cost };
      });
      const totalCost = sum(inputs.map((i) => i.cost)) + c.directCost;
      assert(
        sum(c.outputs.map((o) => o.cost ?? 0)) === totalCost,
        "Total alokasi biaya produk harus sama dengan biaya batch.",
      );
      const lotIds = actualOutputs.map((o) => {
        assert(find(s.products, o.productId).active, "Produk tidak aktif.");
        assert(
          o.expiresOn >= c.date,
          "Masa layak jual harus sesudah tanggal produksi.",
        );
        const id = uid();
        s.lots.push({
          id,
          batchId: source,
          productId: o.productId,
          qty: o.qty,
          ready: o.qty,
          totalCost: o.cost ?? 0,
          disposed: 0,
          disposedCost: 0,
          estimated: Boolean(c.quantityOnly) || c.estimated,
          ...(c.quantityOnly ? { uncosted: true } : {}),
          expiresOn: o.expiresOn,
        });
        return id;
      });
      if (c.directCost) {
        assert(c.accountId, "Pilih akun untuk biaya langsung.");
        ledger(
          s,
          source,
          c.date,
          c.accountId,
          -c.directCost,
          "production",
          "Biaya langsung batch",
        );
      }
      s.batches.push({
        ...(targets ? { targets } : {}),
        id: source,
        date: c.date,
        note: c.note,
        inputs,
        directCost: c.directCost,
        totalCost,
        estimated: Boolean(c.quantityOnly) || c.estimated,
        ...(c.quantityOnly ? { uncosted: true } : {}),
        lotIds,
      });
      if (c.planId) {
        assert(
          find(s.plans, c.planId).category === "production",
          "Biaya langsung hanya merealisasikan kebutuhan produksi.",
        );
        realize(s, c.planId, source, c.directCost);
      }
      break;
    }
    case "delivery": {
      validateOrderFulfillment(
        s,
        c.orderId,
        "outlet",
        c.outletId,
        c.date,
        c.lines,
        "delivery",
      );
      assert(find(s.outlets, c.outletId).active, "Lapak tidak aktif.");
      const stockIssue = readyStockIssues(s, c.lines, c.date)[0];
      assert(!stockIssue, stockIssue?.message ?? "Periksa stok siap kirim.");
      const lines = c.lines.map((l) => {
        const lot = find(s.lots, l.lotId);
        const stockTaken = takeReadyStock(lot, l.qty, c.date);
        return {
          ...l,
          stockTaken,
          id: uid(),
          sold: 0,
          returned: 0,
          damaged: 0,
        };
      });
      s.deliveries.push({
        ...(c.orderId ? { orderId: c.orderId } : {}),
        id: source,
        date: c.date,
        outletId: c.outletId,
        note: c.note,
        lines,
      });
      break;
    }
    case "reconcile": {
      const d = find(s.deliveries, c.deliveryId);
      const nextDayReturns = c.returnPolicy === "next_day";
      const returnDate = nextDayReturnDate(c.salesDate, c.date);
      assert(
        c.lines.every((line) =>
          d.lines.some((current) => current.id === line.lineId),
        ),
        "Pengiriman sudah diubah. Muat ulang sebelum melanjutkan rekonsiliasi.",
      );
      checkDate(s, c.salesDate);
      checkDate(s, c.receiptDate);
      assert(
        c.salesDate >= d.date && c.salesDate <= c.date,
        "Tanggal penjualan harus antara tanggal kirim dan rekonsiliasi.",
      );
      assert(
        new Set(c.lines.map((l) => l.lineId)).size === c.lines.length,
        "Item rekonsiliasi duplikat.",
      );
      assert(
        c.lines.some((l) => l.sold + l.returned + l.damaged > 0) ||
          c.receipt > 0,
        "Isi hasil barang atau setoran terlebih dahulu.",
      );
      for (const l of c.lines) {
        const dl = find(d.lines, l.lineId),
          lot = find(s.lots, dl.lotId);
        assert(
          l.sold + l.returned + l.damaged + l.remaining === remainingQty(dl),
          `Jumlah barang harus sama dengan sisa ${remainingQty(dl)} unit.`,
        );
        if (nextDayReturns) {
          l.saleable = true;
          l.returnedExpiresOn = l.returned > 0 ? returnDate : undefined;
        }
        assert(
          l.returned === 0 || l.saleable,
          "Retur harus dinyatakan layak jual sebelum masuk stok.",
        );
        assert(
          l.returned === 0 ||
            nextDayReturns ||
            c.reuseReturns ||
            lot.expiresOn >= c.date,
          "Retur sudah melewati masa layak jual; catat sebagai rusak.",
        );
        if (l.returned > 0 && c.reuseReturns && !nextDayReturns)
          assert(
            l.returnedExpiresOn && l.returnedExpiresOn >= c.date,
            "Isi tanggal layak pakai retur, minimal tanggal retur diterima.",
          );
        if (l.sold)
          s.sales.push({
            id: uid(),
            source,
            date: c.salesDate,
            outletId: d.outletId,
            lotId: lot.id,
            productId: lot.productId,
            qty: l.sold,
            price: dl.price,
            amount: round(exact(l.sold).mul(dl.price)),
            cost: consumeLotCost(lot, l.sold),
            estimated: lot.estimated,
            ...(lot.uncosted ? { uncosted: true } : {}),
          });
        if (l.damaged)
          s.losses.push({
            id: uid(),
            source,
            date: c.date,
            lotId: lot.id,
            qty: l.damaged,
            cost: consumeLotCost(lot, l.damaged),
            ...(lot.uncosted ? { uncosted: true } : {}),
          });
        lot.ready += l.returned;
        if (l.returned > 0) {
          lot.returnedStock ??= [];
          lot.returnedStock.push({
            id: uid(),
            source,
            date: nextDayReturns ? returnDate : c.date,
            expiresOn: nextDayReturns
              ? returnDate
              : c.reuseReturns
                ? l.returnedExpiresOn!
                : lot.expiresOn,
            receivedQty: l.returned,
            qty: l.returned,
          });
        }
        dl.sold += l.sold;
        dl.returned += l.returned;
        dl.damaged += l.damaged;
      }
      s.reconciliations.push({
        id: source,
        ...(nextDayReturns ? { returnPolicy: "next_day" as const } : {}),
        deliveryId: d.id,
        date: c.date,
        salesDate: c.salesDate,
        note: c.note,
        lines: c.lines,
      });
      if (c.deduction)
        postRecurringPayment(
          s,
          source,
          c.receiptDate,
          {
            ...c.deduction,
            classification: "unclassified",
            confirmDate: false,
            note: c.note,
          },
          actor,
          ledger,
          d.outletId,
        );
      const netReceipt = settlementCash(
        c.receipt,
        c.deduction?.amount ?? 0,
        c.receiptBasis,
      );
      if (netReceipt) {
        assert(c.accountId, "Pilih akun penerima setoran.");
        receive(
          s,
          source,
          c.receiptDate,
          d.outletId,
          c.accountId,
          netReceipt,
          c.note,
          c.receiptBasis === "gross" ? c.receipt : undefined,
        );
      }
      allocateOutlet(s, d.outletId);
      break;
    }
    case "receipt": {
      const order = c.orderId ? find(s.orders, c.orderId) : undefined;
      const targetSales = order ? orderSales(s, order) : [];
      if (order) {
        assert(
          !c.deduction,
          "Pembayaran pesanan dicatat sesuai kas diterima, tanpa potongan tanggungan.",
        );
        assert(
          targetSales.length > 0 &&
            targetSales.every((sale) => sale.outletId === c.outletId),
          "Tujuan pembayaran tidak sesuai tagihan pesanan.",
        );
        assert(
          c.amount <= sum(targetSales.map((sale) => saleDue(s, sale.id))),
          "Pembayaran melebihi sisa tagihan pesanan. Muat ulang sebelum membayar.",
        );
        assert(
          targetSales.every((sale) => sale.date <= c.date),
          "Tanggal pembayaran tidak boleh sebelum penyerahan pesanan.",
        );
      }
      if (c.deduction)
        postRecurringPayment(
          s,
          source,
          c.date,
          {
            ...c.deduction,
            classification: "unclassified",
            confirmDate: false,
            note: c.note,
          },
          actor,
          ledger,
          c.outletId,
        );
      const netAmount = settlementCash(
        c.amount,
        c.deduction?.amount ?? 0,
        c.receiptBasis,
      );
      if (netAmount) {
        const receipt = receive(
          s,
          source,
          c.date,
          c.outletId,
          c.accountId,
          netAmount,
          c.note,
          c.receiptBasis === "gross" ? c.amount : undefined,
        );
        if (order) {
          receipt.orderId = order.id;
          s.ledger.at(-1)!.description =
            `Pembayaran pesanan · ${find(s.outlets, c.outletId).name}`;
          for (const sale of targetSales) {
            const amount = Math.min(
              receiptFree(s, receipt.id),
              saleDue(s, sale.id),
            );
            if (amount > 0) allocate(s, receipt.id, sale.id, amount);
          }
        }
      }
      if (!order && (c.deduction || c.autoAllocate))
        allocateOutlet(s, c.outletId);
      break;
    }
    case "allocate":
      allocate(s, c.receiptId, c.saleId, c.amount);
      break;
    case "cash": {
      if (c.category === "capital" || c.category === "withdrawal")
        assert(
          actor.role === "owner",
          "Modal dan penarikan pemilik hanya dapat dicatat pemilik.",
        );
      ledger(
        s,
        source,
        c.date,
        c.accountId,
        ["capital", "other_income"].includes(c.category) ? c.amount : -c.amount,
        c.category,
        c.description,
      );
      if (c.planId) {
        assert(
          c.category === "expense",
          "Realisasi rencana harus berupa pengeluaran.",
        );
        assert(
          find(s.plans, c.planId).category === "operating",
          "Belanja bahan produksi harus direalisasikan melalui pembelian atau biaya langsung batch agar persediaan dan laba tetap benar.",
        );
      }
      realize(s, c.planId, source, c.amount);
      break;
    }
    case "transfer":
      assert(c.fromId !== c.toId, "Akun asal dan tujuan harus berbeda.");
      ledger(
        s,
        source,
        c.date,
        c.fromId,
        -c.amount,
        "transfer",
        c.note || "Transfer internal",
      );
      ledger(
        s,
        source,
        c.date,
        c.toId,
        c.amount,
        "transfer",
        c.note || "Transfer internal",
      );
      break;
    case "pocket": {
      const a = find(s.accounts, c.accountId);
      const old = c.id ? find(s.pockets, c.id) : null;
      assert(
        !a.archived,
        "Pulihkan akun sumber sebelum mengelola pos tabungan.",
      );
      assert(
        !a.protected || (old && c.amount <= old.amount),
        "Pos virtual tidak dapat dibuat atau ditambah di akun terlindungi.",
      );
      assert(
        !old?.archived || c.archived === false,
        "Pos sudah dihapus. Pulihkan sebelum mengubah alokasinya.",
      );
      if (c.archived === true) {
        assert(
          old && c.amount === 0 && c.expectedAmount === old.amount,
          "Alokasi pos berubah. Muat ulang sebelum menghapus pos.",
        );
        assert(c.reason, "Isi alasan penghapusan pos.");
      }
      if (c.archived === false && old?.archived)
        assert(
          c.amount === 0,
          "Pemulihan pos dimulai dari Rp0. Alokasikan dana setelah dipulihkan.",
        );
      assert(
        !old || old.accountId === c.accountId,
        "Akun pos tidak dapat diubah.",
      );
      assert(
        reserved(s, a.id) - (old?.amount ?? 0) + c.amount <= balance(s, a.id),
        "Alokasi pos melebihi saldo akun.",
      );
      const values = {
        name: c.name,
        accountId: c.accountId,
        amount: c.amount,
        target: c.target,
        protected: c.protected,
        ...(c.archived !== undefined ? { archived: c.archived } : {}),
      };
      if (old) Object.assign(old, values);
      else s.pockets.push({ id: source, ...values });
      break;
    }
    case "debt": {
      checkDate(s, c.date);
      assert(c.principal + c.interest + c.fees > 0, "Isi saldo kewajiban.");
      assert(
        c.minimum <= c.principal + c.interest + c.fees,
        "Minimum melebihi saldo utang.",
      );
      assert(
        !c.criticalReason || c.operatingImpact === 100,
        "Risiko operasi kritis memerlukan dampak 100 dan alasan terdokumentasi.",
      );
      s.debts.push({
        id: source,
        creditor: c.creditor,
        principal: c.principal,
        interest: c.interest,
        fees: c.fees,
        dueDate: c.dueDate,
        minimum: c.minimum,
        operatingImpact: c.operatingImpact,
        risk: c.risk,
        interestFactor: c.interestFactor,
        commitment: c.commitment,
        criticalReason: c.criticalReason,
        allowExtra: c.allowExtra,
        terms: c.terms,
        source,
      });
      if (c.proceedsAccountId) {
        assert(
          c.interest === 0 && c.fees === 0,
          "Penerimaan pinjaman baru menggunakan pokok saja; biaya awal harus dicatat terpisah.",
        );
        ledger(
          s,
          source,
          c.date,
          c.proceedsAccountId,
          c.principal,
          "loan",
          "Penerimaan pinjaman",
        );
      }
      break;
    }
    case "debtPayment": {
      const d = find(s.debts, c.debtId);
      assert(
        !s.recurringRules.some((r) => r.debtId === d.id),
        "Bayar utang ini melalui tanggungan terkait agar tercatat sekali.",
      );
      assert(d.balanceKnown !== false, "Isi saldo utang terlebih dahulu.");
      if (c.amount !== undefined) {
        assert(
          c.principal + c.interest + c.fees === 0,
          "Gunakan nominal total atau rincian pembayaran, jangan keduanya.",
        );
        c.fees = Math.min(c.amount, d.fees);
        c.interest = Math.min(c.amount - c.fees, d.interest);
        c.principal = c.amount - c.fees - c.interest;
      }
      assert(
        c.principal <= d.principal &&
          c.interest <= d.interest &&
          c.fees <= d.fees,
        "Pembayaran melebihi komponen utang terutang.",
      );
      const amount = sum([c.principal, c.interest, c.fees]);
      assert(amount > 0, "Nominal pembayaran harus lebih dari nol.");
      ledger(
        s,
        source,
        c.date,
        c.accountId,
        -amount,
        "debt_payment",
        `Pembayaran utang · ${d.creditor}`,
      );
      d.principal -= c.principal;
      d.interest -= c.interest;
      d.fees -= c.fees;
      d.minimum = Math.max(0, d.minimum - amount);
      s.debtPayments.push({
        id: source,
        date: c.date,
        debtId: d.id,
        accountId: c.accountId,
        principal: c.principal,
        interest: c.interest,
        fees: c.fees,
        amount,
      });
      realize(s, c.planId, source, amount, d.id);
      break;
    }
    case "plan": {
      if (c.recurringRuleId) {
        const rule = find(s.recurringRules, c.recurringRuleId);
        assert(
          c.category === "operating",
          "Referensi tanggungan memakai kategori operasional; bukan duplikasi rencana utang atau bahan.",
        );
        assert(
          c.amount === rule.amount,
          "Rencana terkait tanggungan harus satu kejadian dengan nominal sesuai ketetapan.",
        );
      }
      if (c.category === "debt") {
        assert(c.debtId, "Pilih utang sumber.");
        find(s.debts, c.debtId);
      } else
        assert(!c.debtId, "Kebutuhan non-utang tidak boleh merujuk utang.");
      if (c.pocketId) find(s.pockets, c.pocketId);
      s.plans.push({
        id: source,
        name: c.name,
        date: c.date,
        amount: c.amount,
        category: c.category,
        mandatory: c.mandatory,
        debtId: c.debtId,
        pocketId: c.pocketId,
        status: "planned",
        realizationId: "",
        ...(c.recurringRuleId ? { recurringRuleId: c.recurringRuleId } : {}),
      });
      break;
    }
    case "cancelPlan": {
      const p = find(s.plans, c.planId);
      assert(
        p.status === "planned",
        "Hanya rencana belum direalisasi yang dapat dibatalkan.",
      );
      p.status = "cancelled";
      break;
    }
    case "rules":
      s.businessName = c.businessName;
      s.directSales = c.directSales;
      s.rules = {
        weights: c.weights,
        horizon: c.horizon,
        productionReserve: c.productionReserve,
        version: s.rules.version + 1,
      };
      break;
    case "priority": {
      const result = priority(s, c.date);
      s.runs.push({
        id: source,
        timestamp,
        date: c.date,
        rules: structuredClone(s.rules),
        inputs: {
          cash: result.cash,
          protected: result.protected,
          operating: result.operating,
          debts: structuredClone(s.debts),
          recurring: structuredClone({
            rules: s.recurringRules,
            charges: s.recurringCharges,
            payments: s.recurringPayments,
            attendance: s.attendance,
            holidays: s.holidays,
          }),
          plans: structuredClone(s.plans),
          pockets: structuredClone(s.pockets),
        },
        result,
      });
      break;
    }
    case "period": {
      assert(c.date <= today(), "Periode masa depan tidak dapat ditutup.");
      const p = s.periods.find((x) => x.date === c.date);
      if (c.status === "unlock") {
        assert(p, "Periode belum ditutup.");
        p.status = "verified";
        p.reason = c.reason;
      } else {
        const incomplete =
          s.recurringPayments.some(
            (p) => p.date === c.date && p.classification === "unclassified",
          ) ||
          s.deliveries.some(
            (d) => d.date <= c.date && d.lines.some((l) => remainingQty(l) > 0),
          ) ||
          s.batches.some((b) => b.date === c.date && b.estimated);
        assert(
          !incomplete,
          "Periode masih provisional. Selesaikan rekonsiliasi dan biaya sebelum mengunci.",
        );
        if (p) {
          p.status = c.status;
          p.reason = c.reason;
        } else
          s.periods.push({
            id: source,
            date: c.date,
            status: c.status,
            reason: c.reason,
          });
      }
      break;
    }
    case "reverseCash": {
      const op = find(s.operations, c.sourceId);
      assert(
        ["cash", "transfer"].includes(op.type) && !op.reversedBy,
        "Koreksi mandiri tersedia untuk kas manual dan transfer yang belum dibalik.",
      );
      assert(
        !s.plans.some((p) => p.realizationId === op.id),
        "Transaksi terkait realisasi rencana memerlukan penyesuaian terpisah.",
      );
      if (c.reclassifyTo) {
        const entries = s.ledger.filter((e) => e.source === op.id),
          entry = entries[0];
        assert(
          op.type === "cash" &&
            entries.length === 1 &&
            entry.amount < 0 &&
            !entry.reversalOf,
          "Kategori hanya dapat diubah untuk satu pengeluaran kas manual.",
        );
        checkDate(s, entry.date);
        const category = cashCategory(s, entry);
        assert(
          ["expense", "withdrawal"].includes(category),
          "Kategori transaksi ini tidak dapat diubah menjadi biaya operasional atau penarikan pemilik.",
        );
        assert(
          c.expectedCategory === category,
          "Kategori transaksi berubah. Muat ulang sebelum mengoreksi.",
        );
        assert(
          category !== c.reclassifyTo,
          "Kategori baru masih sama dengan kategori saat ini.",
        );
        cashCategoryChange = {
          sourceId: op.id,
          ledgerId: entry.id,
          date: entry.date,
          fromCategory: category,
          toCategory: c.reclassifyTo,
        };
        break;
      }
      for (const e of s.ledger.filter((x) => x.source === op.id)) {
        ledger(
          s,
          source,
          c.date,
          e.accountId,
          -e.amount,
          e.category,
          `Pembalikan: ${c.reason}`,
        );
        s.ledger.at(-1)!.reversalOf = e.id;
      }
      op.reversedBy = source;
      break;
    }
    case "directSale": {
      validateOrderFulfillment(
        s,
        c.orderId,
        c.outletId ? "outlet" : "direct",
        c.outletId ?? c.customer,
        c.date,
        c.lines,
        "sale",
      );
      const stockIssue = readyStockIssues(s, c.lines, c.date)[0];
      assert(!stockIssue, stockIssue?.message ?? "Periksa stok produk.");
      assert(
        s.directSales || c.outletId,
        "Penjualan langsung belum diaktifkan.",
      );
      if (c.outletId)
        assert(
          c.orderId && find(s.orders, c.orderId).fulfillment === "sale",
          "Penjualan ke lapak harus berasal dari pesanan pasti.",
        );
      else assert(c.customer.trim().length > 0, "Isi nama pelanggan.");
      let outlet = c.outletId
        ? find(s.outlets, c.outletId)
        : s.outlets.find((o) => o.name === `Pelanggan: ${c.customer}`);
      if (outlet) assert(outlet.active, "Lapak atau pelanggan tidak aktif.");
      if (!outlet) {
        outlet = {
          id: uid(),
          name: `Pelanggan: ${c.customer}`,
          contact: "",
          schedule: "",
          active: true,
          prices: {},
        };
        s.outlets.push(outlet);
      }
      let total = 0;
      for (const l of c.lines) {
        const lot = find(s.lots, l.lotId);
        takeReadyStock(lot, l.qty, c.date);
        const amount = round(exact(l.qty).mul(l.price));
        total += amount;
        s.sales.push({
          ...(c.orderId ? { orderId: c.orderId } : {}),
          id: uid(),
          source,
          date: c.date,
          outletId: outlet.id,
          lotId: lot.id,
          productId: lot.productId,
          qty: l.qty,
          price: l.price,
          amount,
          cost: consumeLotCost(lot, l.qty),
          estimated: lot.estimated,
          ...(lot.uncosted ? { uncosted: true } : {}),
        });
      }
      assert(
        c.amountReceived <= total,
        "Uang diterima melebihi penjualan langsung.",
      );
      if (c.amountReceived) {
        assert(c.accountId, "Pilih akun penerima.");
        const receipt = receive(
          s,
          source,
          c.date,
          outlet.id,
          c.accountId,
          c.amountReceived,
          "Penjualan langsung",
        );
        if (c.orderId) {
          receipt.orderId = c.orderId;
          s.ledger.at(-1)!.description = `Pembayaran pesanan · ${outlet.name}`;
          for (const sale of s.sales.filter((sale) => sale.source === source)) {
            const amount = Math.min(
              receiptFree(s, receipt.id),
              saleDue(s, sale.id),
            );
            if (amount > 0) allocate(s, receipt.id, sale.id, amount);
          }
        }
        allocateOutlet(s, outlet.id);
      }
      break;
    }
    default: {
      const exhaustive: never = c;
      throw new DomainError(String(exhaustive));
    }
  }
  if (c.draftId && c.type !== "draft") {
    const draft = find(s.drafts, c.draftId);
    assert(
      draft.status === "draft" &&
        draft.createdBy === actor.id &&
        draft.role === actor.role &&
        draft.kind === c.type,
      "Draf sudah diposting atau tidak sesuai akses.",
    );
    draft.status = "posted";
    draft.postedSource = source;
  }
  assertReturnStock(s.lots);
  recordMovements(previous, s, c, source);
  const productUnitCorrection =
    c.type === "product" &&
    c.id &&
    find(previous.products, c.id).unit !== c.unit
      ? {
          productId: c.id,
          previousUnit: find(previous.products, c.id).unit,
          unit: c.unit,
        }
      : undefined;
  if (c.type === "openingMaterial")
    assert(
      openingHistoryMatches(s, c.materialId),
      "Saldo dan riwayat stok belum seimbang. Tidak ada perubahan yang disimpan.",
    );
  s.operations.push({
    id: source,
    key: c.key,
    fingerprint,
    type: c.type,
    date: c.date,
    timestamp,
    actorId: actor.id,
    ...(cashCategoryChange ? { cashCategoryChange } : {}),
    ...((c.type === "account" && c.id) || c.type === "accountPolicy"
      ? {
          accountChange: {
            accountId: c.type === "account" ? c.id! : c.accountId,
            before: structuredClone(
              find(
                previous.accounts,
                c.type === "account" ? c.id! : c.accountId,
              ),
            ),
            after: structuredClone(
              find(s.accounts, c.type === "account" ? c.id! : c.accountId),
            ),
          },
        }
      : {}),
    ...(c.type === "pocket" && c.id
      ? {
          pocketChange: {
            pocketId: c.id,
            before: structuredClone(find(previous.pockets, c.id)),
            after: structuredClone(find(s.pockets, c.id)),
          },
        }
      : {}),
    ...(c.type === "deliveryCorrection"
      ? {
          deliveryCorrection: {
            deliveryId: c.deliveryId,
            before: structuredClone(find(previous.deliveries, c.deliveryId)),
            after: structuredClone(find(s.deliveries, c.deliveryId)),
          },
        }
      : {}),
    ...(c.type === "recurringPay" && c.fromReceiptId
      ? {
          receiptDeductionCorrection: {
            receiptId: c.fromReceiptId,
            amount: c.amount,
            previousAmount: receiptNet(previous, c.fromReceiptId),
            netAmount: receiptNet(s, c.fromReceiptId),
          },
        }
      : {}),
    ...(c.type === "openingStock" && c.correctLotId
      ? {
          productionStockCorrection: {
            lotId: c.correctLotId,
            originSourceId:
              find(previous.lots, c.correctLotId).batchId || c.correctLotId,
            previousQty: find(previous.lots, c.correctLotId).qty,
            qty: c.qty,
            previousReady: find(previous.lots, c.correctLotId).ready,
            ready: find(s.lots, c.correctLotId).ready,
          },
        }
      : {}),
    ...(c.type === "openingStock" && c.recoverReturnLotId
      ? {
          returnStockRecovery: {
            lotId: c.recoverReturnLotId,
            returns: legacyReturnRecovery(
              previous,
              c.recoverReturnLotId,
              c.date,
            ).records,
          },
        }
      : {}),
    ...(productUnitCorrection ? { productUnitCorrection } : {}),
    ...(c.type === "purchase" && c.materialCounts
      ? {
          materialCount: {
            items: c.materialCounts.map((count) =>
              countMaterialUse(
                find(previous.materials, count.materialId),
                count.remainingQty,
              ),
            ),
          },
        }
      : {}),
    ...(c.type === "openingMaterial" && c.correctSourceId
      ? {
          openingCorrection: {
            sourceId: c.correctSourceId,
            materialId: c.materialId,
            previousQty: find(previous.materials, c.materialId).qty,
            previousValue: find(previous.materials, c.materialId).value,
            qty: find(s.materials, c.materialId).qty,
            value: c.value,
            ...(c.openingDate ? { openingDate: c.openingDate } : {}),
          },
        }
      : {}),
    ...(c.type === "openingMaterial" && !c.correctSourceId
      ? {
          openingSnapshot: {
            materialId: c.materialId,
            qty: c.qty,
            value: c.value,
          },
          ...(c.recoverMissingHistory ? { openingRecovery: true } : {}),
        }
      : {}),
  });
  s.audit.push({
    id: uid(),
    timestamp,
    actorId: actor.id,
    role: actor.role,
    action: cashCategoryChange
      ? "cashCategory"
      : c.type === "openingStock" && c.recoverReturnLotId
        ? "recoverLegacyReturns"
        : c.type === "openingStock" && c.correctLotId
          ? "correctProductionStock"
          : c.type,
    source,
    reason: productUnitCorrection
      ? `Perbaikan nama satuan produk: ${productUnitCorrection.previousUnit} → ${productUnitCorrection.unit}. Jumlah stok dan transaksi tidak dikonversi.`
      : reason,
  });
  s.revision++;
  return { state: s, sourceId: source, duplicate: false };
}
export type { Command };

function recordMovements(before: State, s: State, c: Command, source: string) {
  const move = (
    itemType: "material" | "product",
    itemId: string,
    lotId: string,
    from: string,
    to: string,
    qty: string | number,
    cost: number,
    date = c.date,
    reversalOf?: string,
  ) => {
    if (exact(qty).gt(0))
      s.movements.push({
        id: uid(),
        source,
        date,
        itemType,
        itemId,
        lotId,
        from,
        to,
        qty: String(qty),
        cost,
        ...(reversalOf ? { reversalOf } : {}),
        ...(itemType === "product" &&
        s.lots.find((lot) => lot.id === lotId)?.uncosted
          ? { uncosted: true }
          : {}),
      });
  };
  if (c.type === "openingMaterial") {
    if (c.correctSourceId) {
      if (c.openingDate) {
        const moves = before.movements.filter(
          (move) =>
            move.itemType === "material" && move.itemId === c.materialId,
        );
        const reversed = new Set(
          moves.flatMap((move) => (move.reversalOf ? [move.reversalOf] : [])),
        );
        for (const original of moves.filter(
          (move) => !move.reversalOf && !reversed.has(move.id),
        )) {
          move(
            "material",
            c.materialId,
            "",
            original.to === "warehouse" ? "warehouse" : "opening_correction",
            original.to === "warehouse" ? "opening_correction" : "warehouse",
            original.qty,
            original.cost,
            original.date,
            original.id,
          );
        }
        move(
          "material",
          c.materialId,
          "",
          "opening_correction",
          "warehouse",
          c.qty,
          c.value,
          c.openingDate,
        );
        return;
      }
      const old = find(before.materials, c.materialId);
      move(
        "material",
        c.materialId,
        "",
        "warehouse",
        "opening_correction",
        old.qty,
        old.value,
      );
      move(
        "material",
        c.materialId,
        "",
        "opening_correction",
        "warehouse",
        c.qty,
        c.value,
      );
    } else
      move(
        "material",
        c.materialId,
        "",
        "opening",
        "warehouse",
        c.qty,
        c.value,
      );
  }
  if (c.type === "purchase" && c.materialCounts)
    for (const count of c.materialCounts) {
      const use = countMaterialUse(
        find(before.materials, count.materialId),
        count.remainingQty,
      );
      move(
        "material",
        count.materialId,
        "",
        "warehouse",
        "material_use",
        use.usedQty,
        use.usedCost,
      );
    }
  if (c.type === "purchase" && !c.dailyOnly)
    for (const l of c.lines)
      move(
        "material",
        l.materialId,
        "",
        "supplier",
        "warehouse",
        l.qty,
        l.amount,
      );
  if (c.type === "production") {
    const batch = find(s.batches, source);
    for (const l of batch.inputs)
      move(
        "material",
        l.materialId,
        "",
        "warehouse",
        "production",
        l.qty,
        l.cost,
      );
    for (const id of batch.lotIds) {
      const l = find(s.lots, id);
      move(
        "product",
        l.productId,
        l.id,
        "production",
        "warehouse",
        l.qty,
        l.totalCost,
      );
    }
  }
  if (c.type === "openingStock" && c.correctLotId) {
    const lot = find(s.lots, c.correctLotId),
      delta = lot.qty - find(before.lots, lot.id).qty;
    move(
      "product",
      lot.productId,
      lot.id,
      delta > 0 ? "stock_correction" : "warehouse",
      delta > 0 ? "warehouse" : "stock_correction",
      Math.abs(delta),
      0,
    );
  }
  if (c.type === "openingStock" && !c.correctLotId && !c.recoverReturnLotId)
    move(
      "product",
      c.productId,
      source,
      "opening",
      "warehouse",
      c.qty,
      c.value,
    );
  if (c.type === "delivery")
    for (const l of c.lines) {
      const lot = find(s.lots, l.lotId);
      move(
        "product",
        lot.productId,
        lot.id,
        "warehouse",
        `outlet:${c.outletId}`,
        l.qty,
        round(exact(lot.totalCost).mul(l.qty).div(lot.qty)),
      );
    }
  if (c.type === "deliveryCorrection") {
    const old = find(before.deliveries, c.deliveryId),
      next = find(s.deliveries, c.deliveryId);
    for (const line of old.lines) {
      const lot = find(s.lots, line.lotId);
      move(
        "product",
        lot.productId,
        lot.id,
        `outlet:${old.outletId}`,
        "warehouse",
        line.qty,
        round(exact(lot.totalCost).mul(line.qty).div(lot.qty)),
      );
    }
    for (const line of next.lines) {
      const lot = find(s.lots, line.lotId);
      move(
        "product",
        lot.productId,
        lot.id,
        "warehouse",
        `outlet:${next.outletId}`,
        line.qty,
        round(exact(lot.totalCost).mul(line.qty).div(lot.qty)),
      );
    }
  }
  if (c.type === "reconcile") {
    const d = find(s.deliveries, c.deliveryId);
    for (const l of c.lines) {
      const dl = find(d.lines, l.lineId),
        lot = find(s.lots, dl.lotId);
      move(
        "product",
        lot.productId,
        lot.id,
        `outlet:${d.outletId}`,
        "warehouse",
        l.returned,
        round(exact(lot.totalCost).mul(l.returned).div(lot.qty)),
      );
    }
  }
  for (const sale of s.sales.filter(
    (x) =>
      x.source === source &&
      !before.sales.some((y) => y.id === x.id) &&
      x.productId,
  ))
    move(
      "product",
      sale.productId,
      sale.lotId,
      c.type === "directSale" ? "warehouse" : `outlet:${sale.outletId}`,
      "sold",
      sale.qty,
      sale.cost,
      sale.date,
    );
  for (const loss of s.losses.filter((x) => x.source === source)) {
    const lot = find(s.lots, loss.lotId),
      d = c.type === "reconcile" ? find(s.deliveries, c.deliveryId) : null;
    move(
      "product",
      lot.productId,
      lot.id,
      d ? `outlet:${d.outletId}` : "warehouse",
      "loss",
      loss.qty,
      loss.cost,
    );
  }
}
