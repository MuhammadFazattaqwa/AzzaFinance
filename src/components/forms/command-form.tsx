"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Plus,
  X,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Trash2,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionMenuFocus } from "@/components/ui/action-menu";
import type { State } from "@/lib/domain/types";
import { cashCategory } from "@/lib/domain/cash-category";
import { today, rupiah, number, dateLabel } from "@/lib/formatting";
import { nextDayReturnDate } from "@/features/settlements/return-policy";
import {
  settlementAccount as preferredSettlementAccount,
  accountArchiveReason,
  accountKinds,
} from "@/features/savings/service";
import { legacyReturnRecovery } from "@/features/settlements/legacy-returns";
import { remainingQty, sum } from "@/lib/domain/finance";
import { completeReport } from "@/features/settlements/complete-report";
import { PaymentButton } from "@/features/recurring/payment-dialog";
import { RuleButton } from "@/features/recurring/rule-dialog";
import { openingMaterialCorrection } from "@/features/materials/opening-correction";
import {
  productSelectionIssues,
  productReadyQty,
  combineProductLines,
} from "@/lib/domain/product-selection";
import { stockForDeliveryEdit } from "@/features/distribution/correction";
import { productionStockCorrection } from "@/features/production/stock-correction";
import {
  suggestedOutletDeduction,
  settlementCash,
} from "@/features/settlements/outlet-deduction";
import { receiptNet } from "@/lib/domain/finance";
import { productStock } from "@/lib/domain/product-stock";
import {
  productionTargets,
  validateProductionTargets,
} from "@/features/production/targets";
import { ProductionTargetPreview } from "@/features/production/target-preview";
import {
  orderProgress,
  prepareOrderFulfillment,
} from "@/features/orders/service";
import {
  buildDailyPurchase,
  prepareDailyPurchaseLines,
  updateDailyPurchaseLine,
} from "@/features/materials/daily-purchases";
type Option = { value: string; label: string };
type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "date" | "checkbox" | "select" | "textarea";
  options?: Option[];
  default?: string | number | boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  min?: number;
};
type Line = Record<string, string | number | boolean>;
const factorOptions = [
  { value: "", label: "Belum dikonfirmasi" },
  ...[
    [0, "Tidak ada"],
    [25, "Rendah"],
    [50, "Sedang"],
    [75, "Tinggi"],
    [100, "Kritis"],
  ].map(([n, l]) => ({ value: String(n), label: `${n} · ${l}` })),
];
export function formConfig(
  kind: string,
  s: State,
  initial: Record<string, unknown> = {},
): { title: string; fields: Field[]; hint: string } {
  const options = (items: { id: string; name: string }[]) =>
    items.map((i) => ({ value: i.id, label: i.name }));
  const accounts = s.accounts
      .filter((a) => !a.archived)
      .map((a) => ({
        value: a.id,
        label: `${a.name} · ${accountKinds[a.kind]}`,
      })),
    outlets = options(s.outlets),
    debts = s.debts.map((d) => ({ value: d.id, label: d.creditor }));
  const settlementAccount = preferredSettlementAccount(s)?.id;
  const m = (key: string, label: string, def = 0, optional = false): Field => ({
    key,
    label,
    type: "number",
    default: def,
    optional,
  });
  const t = (
    key: string,
    label: string,
    def = "",
    optional = false,
  ): Field => ({ key, label, default: def, optional });
  const sel = (
    key: string,
    label: string,
    opts: Option[],
    optional = false,
  ): Field => ({ key, label, type: "select", options: opts, optional });
  const check = (key: string, label: string, def = false): Field => ({
    key,
    label,
    type: "checkbox",
    default: def,
    optional: true,
  });
  const date: Field = {
    key: "date",
    label: "Tanggal pencatatan",
    type: "date",
    default: today(),
  };
  const note: Field = {
    key: "note",
    label: "Catatan",
    type: "textarea",
    optional: true,
  };
  const configs: Record<
    string,
    { title: string; fields: Field[]; hint: string }
  > = {
    accountEdit: {
      title: "Ubah akun",
      hint: "Nama, jenis, dan perlindungan bisa diubah. Saldo tetap mengikuti transaksi; tidak memasukkan saldo awal lagi.",
      fields: [
        date,
        t("name", "Nama akun"),
        sel(
          "kind",
          "Jenis akun",
          Object.entries(accountKinds).map(([value, label]) => ({
            value,
            label,
          })),
        ),
        check("protected", "Lindungi dana dari pengeluaran"),
      ],
    },
    accountArchive: {
      title: "Hapus akun dari daftar",
      hint: "Akun dengan saldo Rp0 dapat dihapus dari daftar aktif. Riwayat transaksi disimpan dan akun bisa dipulihkan.",
      fields: [
        date,
        t("reason", "Keterangan", "Hapus akun kosong dari daftar aktif."),
      ],
    },
    accountRestore: {
      title: "Pulihkan akun",
      hint: "Akun kembali dapat digunakan. Saldo dan transaksi lama tidak ditambah atau diulang.",
      fields: [
        date,
        t("reason", "Keterangan", "Pulihkan akun ke daftar aktif."),
      ],
    },
    pocketArchive: {
      title: "Hapus pos tabungan",
      hint: "Alokasi pos dilepaskan menjadi uang yang dapat digunakan di akun sumber. Tidak mengurangi saldo kas atau memindahkan uang.",
      fields: [
        date,
        t(
          "reason",
          "Keterangan",
          "Hapus pos tabungan dan lepaskan alokasinya.",
        ),
      ],
    },
    pocketRestore: {
      title: "Pulihkan pos tabungan",
      hint: "Pos dipulihkan dengan alokasi Rp0. Dana dapat disisihkan kembali setelah pos aktif.",
      fields: [date, t("reason", "Keterangan", "Pulihkan pos tabungan.")],
    },
    orderCancel: {
      title: "Batalkan sisa pesanan",
      hint: "Barang yang sudah diserahkan tetap tercatat. Pembatalan hanya menghentikan sisa pesanan, tanpa mengubah stok atau kas.",
      fields: [date, t("reason", "Alasan pembatalan")],
    },
    holidayCancel: {
      title: "Batalkan hari libur",
      hint: "Jadwal tanggungan yang sebelumnya ditiadakan akan berlaku kembali. Riwayat pembayaran dan saldo utang tetap sama.",
      fields: [date, t("reason", "Alasan pembatalan")],
    },
    recurringImport: {
      title: "Terapkan ketetapan tanggungan",
      hint: "Menyimpan 17 ketetapan nominal dari pemilik. Harian setiap hari kalender; Emy hanya jika hadir; Mama Titik dipotong setoran. Tidak membuat pembayaran atau saldo utang rekaan. Jadwal mingguan/bulanan tetap belum ditentukan.",
      fields: [date],
    },
    recurringDebtSync: {
      title: "Hubungkan utang",
      hint: "Hubungkan jadwal dan riwayat pembayaran. Saldo yang belum diketahui tetap kosong.",
      fields: [date],
    },
    debtBalanceSet: {
      title: "Isi saldo utang",
      hint: "Isi sisa saldo saat ini. Pembayaran sebelumnya tidak dikurangkan lagi.",
      fields: [
        date,
        sel("debtId", "Utang", debts),
        m("principal", "Sisa pokok (Rp)"),
        m("interest", "Bunga terutang (Rp)"),
        m("fees", "Biaya terutang (Rp)"),
      ],
    },
    recurringOwnerSchedule: {
      title: "Terapkan jadwal pembayaran pemilik",
      hint: "Amarta Rabu; Mbak Jum Minggu; BTPN mulai 4 Januari 2027 dan Mekar mulai 5 Januari 2027 setiap 14 hari; Faza mulai 12 Januari 2027 setiap 5 hari. Bank Jatim akhir bulan; BRI Ayah tanggal 26; BRI KUR 20; Bina Arta 10; PKK Ketok 5. Tidak memposting pembayaran atau mengubah nominal/status lunas.",
      fields: [date],
    },
    recurringSettle: {
      title: "Tandai tanggungan lunas keseluruhan",
      hint: "Menghentikan kewajiban berikutnya setelah tanggal ini. Tidak membuat pembayaran, tidak menghapus histori, dan tidak menutup saldo utang lain secara otomatis. Arisan, belanja, dan bayaran Emy berkelanjutan.",
      fields: [
        date,
        sel(
          "ruleId",
          "Tanggungan",
          s.recurringRules
            .filter((r) => r.status === "active" && !r.ongoing)
            .map((r) => ({ value: r.id, label: r.name })),
        ),
        t("reason", "Dasar / keterangan lunas"),
      ],
    },
    attendance: {
      title: "Kehadiran & bayaran Emy",
      hint: "Hadir: kewajiban Rp60.000. Tidak masuk: Rp0, tanpa transaksi kas. Kehadiran yang bayarannya sudah dicatat tidak bisa diubah menjadi tidak masuk.",
      fields: [
        date,
        sel(
          "ruleId",
          "Bayaran berbasis kehadiran",
          s.recurringRules
            .filter((r) => r.attendanceRequired)
            .map((r) => ({ value: r.id, label: r.name })),
        ),
        sel("status", "Kehadiran", [
          { value: "present", label: "Hadir" },
          { value: "absent", label: "Tidak masuk · Rp0" },
        ]),
        note,
      ],
    },
    recurringPay: {
      title: "Bayar tanggungan",
      hint: "Isi nominal, tanggal, dan sumber dana.",
      fields: [
        date,
        sel(
          "ruleId",
          "Tanggungan",
          s.recurringRules.map((r) => ({
            value: r.id,
            label: `${r.name} · ${rupiah(r.amount)}`,
          })),
        ),
        {
          key: "chargeDate",
          label: "Tanggal kewajiban yang dibayar",
          type: "date",
          default: today(),
        },
        m("amount", "Nominal dibayar / dipotong (Rp)"),
        sel(
          "accountId",
          "Akun pembayaran (kosongkan untuk potongan setoran)",
          accounts,
          true,
        ),
        note,
      ],
    },
    accountPolicy: {
      title: "Kebijakan perlindungan akun",
      hint: "Membuka perlindungan tidak memindahkan uang. Perubahan ini memerlukan alasan dan dicatat dalam audit.",
      fields: [
        date,
        sel("accountId", "Akun", accounts),
        check("protected", "Lindungi akun dari pengeluaran"),
        t("reason", "Alasan perubahan"),
      ],
    },
    product: {
      title: initial.id ? "Ubah produk" : "Tambah produk",
      hint: "Perubahan harga hanya berlaku untuk transaksi berikutnya.",
      fields: [
        t("name", "Nama produk"),
        {
          ...t("unit", "Satuan jual"),
          hint: "Contoh: Biji atau Paket. Perbaikan nama satuan tidak mengubah jumlah stok atau isi kemasan.",
        },
        m("price", "Harga setoran default (Rp)"),
        check("active", "Produk aktif", true),
      ],
    },
    material: {
      title: initial.id ? "Ubah bahan baku" : "Tambah bahan baku",
      hint: "Tentukan satuan pembelian. Jumlah dibeli dicatat per tanggal, tanpa menghitung persediaan.",
      fields: [
        t("name", "Nama bahan"),
        t("unit", "Satuan pembelian (gram, ml, pcs, dll.)"),
        {
          key: "referencePrice",
          label: "Harga acuan per unit (Rp)",
          type: "number",
          optional: true,
        },
      ],
    },
    templateMaterials: {
      title: "Daftarkan bahan dari template",
      hint: "Menyimpan daftar bahan, satuan pembelian dan harga acuan. Belanja serta pembayaran dicatat setelah bahan terdaftar.",
      fields: [date],
    },
    outlet: {
      title: initial.id ? "Ubah lapak & harga" : "Tambah lapak",
      hint: "Model konsinyasi menggunakan harga setoran neto. Harga khusus hanya berlaku untuk pengiriman baru.",
      fields: [
        t("name", "Nama lapak"),
        t("contact", "Kontak", "", true),
        t("schedule", "Kesepakatan / jadwal setor", "", true),
        check("active", "Lapak aktif", true),
      ],
    },
    account: {
      title: "Tambah akun & saldo awal",
      hint: "Saldo awal merupakan posisi pembukaan, bukan pemasukan atau laba.",
      fields: [
        date,
        t("name", "Nama akun"),
        sel("kind", "Jenis akun", [
          { value: "cash", label: "Kas tunai" },
          { value: "bank", label: "Rekening bank" },
          { value: "savings", label: "Tabungan riil" },
        ]),
        m("opening", "Saldo pembukaan (Rp)"),
        check("protected", "Lindungi dana akun dari pengeluaran"),
      ],
    },
    openingMaterial: {
      title: "Stok awal bahan",
      hint: "Hanya untuk bahan yang belum pernah dibeli atau digunakan.",
      fields: [
        date,
        sel("materialId", "Bahan", options(s.materials)),
        t("qty", "Jumlah dalam satuan stok"),
        m("value", "Total nilai stok awal (Rp)"),
        {
          ...t("reason", "Keterangan stok awal"),
          hint: "Contoh: Sisa bahan yang sudah tersedia sebelum mulai memakai aplikasi.",
        },
      ],
    },
    correctOpeningMaterial: {
      title: "Koreksi stok awal bahan",
      hint: "Catatan awal tetap tersimpan. Koreksi tanggal, jumlah atau nilai dicatat berjejak tanpa mengubah kas. Hanya untuk bahan yang belum dibeli lagi atau dipakai produksi.",
      fields: [
        {
          key: "openingDate",
          label: "Tanggal stok awal yang benar",
          type: "date",
          default: today(),
        },
        t(
          "qty",
          `Jumlah stok yang benar (${s.materials.find((m) => m.id === initial.materialId)?.unit ?? "satuan stok"})`,
        ),
        m("value", "Total nilai stok yang benar (Rp)"),
        {
          ...t("reason", "Alasan koreksi"),
          hint: "Contoh: Salah memasukkan jumlah pada catatan stok awal.",
        },
      ],
    },
    recoverOpeningMaterial: {
      title: "Pulihkan riwayat stok awal",
      hint: "Mencatat ulang riwayat yang hilang berdasarkan saldo bahan yang masih tersimpan. Jumlah dan nilai stok tidak ditambah lagi.",
      fields: [
        { ...date, label: "Tanggal stok awal yang benar" },
        {
          ...t("reason", "Keterangan pemulihan"),
          hint: "Contoh: Riwayat terhapus manual; saldo bahan masih benar.",
        },
      ],
    },
    openingStock: {
      title: "Stok awal produk",
      hint: "Masukkan nilai historis stok, bukan harga jual. Satuan mengikuti katalog.",
      fields: [
        date,
        sel("productId", "Produk", options(s.products)),
        m("qty", "Jumlah unit jual", 1),
        m("value", "Nilai biaya stok (Rp)"),
        {
          key: "expiresOn",
          label: "Layak jual sampai",
          type: "date",
          default: today(),
        },
        check("estimated", "Nilai biaya masih estimasi"),
        {
          ...t("reason", "Keterangan stok awal"),
          hint: "Contoh: Produk jadi yang sudah tersedia sebelum mulai memakai aplikasi.",
        },
      ],
    },
    openingReceivable: {
      title: "Piutang awal lapak",
      hint: "Saldo pembukaan ini tidak dimasukkan ke omzet periode.",
      fields: [
        date,
        sel("outletId", "Lapak", outlets),
        m("amount", "Piutang pembukaan (Rp)"),
        t("reason", "Dasar piutang awal"),
      ],
    },
    correctProductionStock: {
      title: "Ubah jumlah hasil produksi",
      hint: "Isi total jumlah hasil produksi yang benar, bukan sisa stok gudang. Koreksi hanya menyesuaikan stok siap; pengiriman dan setoran tetap tercatat.",
      fields: [
        {
          ...m("qty", "Jumlah produksi yang benar", 1),
          hint: "Total hasil produksi untuk lot ini, termasuk barang yang sudah dikirim.",
        },
        t("reason", "Alasan koreksi", "Kesalahan input jumlah produksi"),
      ],
    },
    purchase: {
      title: "Catat pembelian bahan",
      hint: "Catat jumlah dan biaya pembelian pada tanggal belanja. Jumlah hari sebelumnya tidak dibawa ke hari berikutnya. Pembelian tunai mengurangi akun yang dipilih; pembelian kredit mencatat utang.",
      fields: [
        { ...date, label: "Tanggal belanja" },
        check("credit", "Pembelian kredit / belum dibayar"),
        sel("accountId", "Akun pembayaran (untuk tunai)", accounts, true),
        {
          key: "dueDate",
          label: "Jatuh tempo kredit (jika diketahui)",
          type: "date",
          optional: true,
        },
      ],
    },
    production: {
      title: "Catat hasil produksi",
      hint: "Isi target total stok siap per produk. Angka isian tetap; sistem menampilkan berapa dari retur, stok lain, dan produksi baru yang perlu dibuat.",
      fields: [date, note],
    },
    delivery: {
      title: "Buat pengiriman",
      hint: "Konsinyasi memindahkan lokasi stok. Pengiriman belum mengakui penjualan atau kas.",
      fields: [date, sel("outletId", "Lapak tujuan", outlets), note],
    },
    deliveryCorrection: {
      title: "Ubah pengiriman",
      hint: "Perbaiki barang, jumlah, atau harga. Stok dari isian lama dikembalikan lalu disesuaikan dengan isian baru. Tanggal dan lapak tetap; riwayat koreksi disimpan.",
      fields: [
        { ...date, label: "Tanggal pengiriman" },
        sel("outletId", "Lapak tujuan", outlets),
        note,
        t("reason", "Alasan koreksi"),
      ],
    },
    recoverLegacyReturns: {
      title: "Pulihkan retur lama",
      fields: [date, t("reason", "Keterangan pemulihan")],
      hint: "Memulihkan rincian retur dari laporan lama yang sudah tercatat dan belum dikirim lagi. Jumlah barang, produksi, penjualan, dan setoran tetap.",
    },
    reconcile: {
      title: "Rekonsiliasi & setoran",
      hint: "Isi hanya hasil yang sudah dipastikan. Sisa adalah barang yang masih berada di lapak setelah pencatatan ini.",
      fields: [
        date,
        sel(
          "deliveryId",
          "Pengiriman",
          s.deliveries
            .filter((d) => d.lines.some((l) => remainingQty(l) > 0))
            .map((d) => ({
              value: d.id,
              label: `${s.outlets.find((o) => o.id === d.outletId)?.name} · ${dateLabel(d.date)} · ${d.id.slice(0, 6)}`,
            })),
        ),
        {
          key: "salesDate",
          label: "Tanggal penjualan sebenarnya",
          type: "date",
          default: today(),
        },
        m("receipt", "Setoran diterima (Rp, boleh nol)"),
        {
          ...sel("accountId", "Akun penerima setoran", accounts, true),
          default: settlementAccount,
        },
        {
          key: "receiptDate",
          label: "Tanggal uang diterima",
          type: "date",
          default: today(),
        },
        note,
      ],
    },
    receipt: {
      title: initial.orderId
        ? "Catat pembayaran pesanan"
        : "Catat setoran saja",
      hint: initial.orderId
        ? "Pembayaran masuk ke akun penerima dan melunasi tagihan pesanan ini, tanpa menambah penjualan atau mengurangi stok lagi."
        : "Uang masuk ke akun penerima dan otomatis membayar tagihan lapak yang paling lama. Kelebihan uang tetap tersimpan untuk tagihan berikutnya.",
      fields: [
        date,
        sel("outletId", "Lapak", outlets),
        {
          ...sel("accountId", "Akun penerima", accounts),
          default: settlementAccount,
        },
        m("amount", "Setoran diterima (Rp)"),
        note,
      ],
    },
    correctReceiptDeduction: {
      title: "Koreksi potongan setoran",
      hint: "Mengoreksi setoran yang sebelumnya dimasukkan sebelum potongan. Catatan awal tetap tersimpan; selisih kas dan pembayaran tanggungan dicatat bersama pada tanggal setoran asal.",
      fields: [
        m("amount", "Potongan setoran (Rp)"),
        t(
          "note",
          "Alasan koreksi",
          "Setoran sebelumnya dicatat sebelum potongan Mama Titik.",
        ),
      ],
    },
    allocate: {
      title: "Alokasikan setoran",
      hint: "Alokasi mengurangi piutang tanpa menambah kas lagi. Setoran dan tagihan harus dari lapak yang sama.",
      fields: [
        date,
        sel(
          "receiptId",
          "Setoran",
          s.receipts.map((r) => ({
            value: r.id,
            label: `${s.outlets.find((o) => o.id === r.outletId)?.name} · ${dateLabel(r.date)} · ${rupiah(receiptNet(s, r.id))} · ${r.id.slice(0, 6)}`,
          })),
        ),
        sel(
          "saleId",
          "Tagihan penjualan",
          s.sales.map((x) => ({
            value: x.id,
            label: `${s.outlets.find((o) => o.id === x.outletId)?.name} · ${dateLabel(x.date)} · ${rupiah(x.amount)} · ${x.id.slice(0, 6)}`,
          })),
        ),
        m("amount", "Alokasi (Rp)"),
      ],
    },
    cash: {
      title: "Catat transaksi",
      hint: "Gunakan formulir setoran, pembelian, atau utang untuk transaksi dari modul tersebut agar tidak dicatat dua kali.",
      fields: [
        date,
        sel("category", "Jenis transaksi", [
          { value: "expense", label: "Pengeluaran operasional" },
          { value: "other_income", label: "Pendapatan lain" },
          { value: "capital", label: "Setoran modal pemilik" },
          { value: "withdrawal", label: "Penarikan pemilik" },
        ]),
        sel("accountId", "Akun", accounts),
        m("amount", "Nominal (Rp)"),
        t("description", "Keterangan"),
      ],
    },
    transfer: {
      title: "Transfer antar-akun",
      hint: "Total kas usaha tetap sama. Transfer ke tabungan bukan beban.",
      fields: [
        date,
        sel("fromId", "Akun asal", accounts),
        {
          ...sel("toId", "Akun tujuan", accounts),
          default: accounts.find(
            (a) => a.value !== (initial.fromId ?? accounts[0]?.value),
          )?.value,
        },
        m("amount", "Nominal transfer (Rp)"),
        note,
      ],
    },
    pocket: {
      title: initial.id
        ? "Ubah / lepaskan alokasi pos"
        : "Alokasikan pos virtual",
      hint: "Pos adalah bagian saldo akun sumber. Isi nol untuk melepaskan alokasi; total kas tidak bertambah.",
      fields: [
        date,
        t("name", "Nama pos"),
        sel("accountId", "Akun sumber", accounts),
        m("amount", "Saldo alokasi baru (Rp)"),
        m("target", "Target opsional (Rp, nol jika belum ada)"),
        check("protected", "Dana terlindungi dari anggaran utang", true),
      ],
    },
    debt: {
      title: "Tambah utang",
      hint: "Pokok, bunga, dan biaya merupakan saldo kewajiban yang sudah terutang pada pembukaan. Data yang belum diketahui harus tetap kosong.",
      fields: [
        date,
        t("creditor", "Kreditur"),
        m("principal", "Sisa pokok (Rp)"),
        m("interest", "Bunga sudah terutang (Rp)"),
        m("fees", "Denda / biaya sudah terutang (Rp)"),
        {
          key: "dueDate",
          label: "Jatuh tempo (jika diketahui)",
          type: "date",
          optional: true,
        },
        m("minimum", "Minimum kewajiban ini (Rp)"),
        ...[
          ["operatingImpact", "Dampak operasional"],
          ["risk", "Risiko / denda"],
          ["interestFactor", "Band biaya bunga"],
          ["commitment", "Komitmen pembayaran"],
        ].map(([key, label]): Field => sel(key, label, factorOptions, true)),
        t("criticalReason", "Bukti risiko penghentian operasi", "", true),
        {
          key: "terms",
          label: "Ketentuan & kesepakatan",
          type: "textarea",
          optional: true,
        },
        check("allowExtra", "Kreditur mengizinkan pembayaran tambahan"),
        sel(
          "proceedsAccountId",
          "Akun penerimaan (hanya pinjaman baru)",
          accounts,
          true,
        ),
      ],
    },
    debtPayment: {
      title: "Catat pembayaran utang",
      hint: "Pembayaran mengurangi kas dan komponen kewajiban. Bunga yang sudah diakui tidak dibebankan kembali. Konfirmasi ini mencatat pembayaran aktual.",
      fields: [
        date,
        sel("debtId", "Utang", debts),
        sel("accountId", "Akun pembayaran", accounts),
        m("principal", "Pembayaran pokok (Rp)"),
        m("interest", "Pembayaran bunga terutang (Rp)"),
        m("fees", "Pembayaran denda / biaya (Rp)"),
      ],
    },
    rules: {
      title: "Aturan & profil usaha",
      hint: "Bobot harus berjumlah 100%. Cadangan produksi adalah buffer minimum, tidak dijumlah dua kali dengan rencana produksi.",
      fields: [
        t("businessName", "Nama usaha", s.businessName),
        m("horizon", "Horizon (hari)", s.rules.horizon),
        m(
          "productionReserve",
          "Cadangan minimum produksi (Rp)",
          s.rules.productionReserve,
        ),
        ...s.rules.weights.map((v, i) =>
          m(
            `weight${i}`,
            [
              "Bobot urgensi (%)",
              "Bobot dampak operasi (%)",
              "Bobot risiko (%)",
              "Bobot bunga (%)",
              "Bobot komitmen (%)",
            ][i],
            v,
          ),
        ),
        check("directSales", "Aktifkan penjualan langsung", s.directSales),
      ],
    },
    priority: {
      title: "Simpan hasil prioritas",
      hint: "Menyimpan aturan, sumber data, alasan dan saran saat ini untuk ditinjau. Tidak menjalankan pembayaran.",
      fields: [date],
    },
    period: {
      title: "Verifikasi / kunci periode",
      hint: "Periode terbuka dengan pengiriman belum selesai atau biaya estimasi tidak dapat dikunci. Pembukaan ulang wajib beralasan.",
      fields: [
        date,
        sel("status", "Tindakan", [
          { value: "verified", label: "Verifikasi periode" },
          { value: "locked", label: "Kunci periode" },
          { value: "unlock", label: "Buka ulang periode" },
        ]),
        t("reason", "Alasan / catatan verifikasi"),
      ],
    },
    cashCategory: {
      title: "Ubah kategori pengeluaran",
      hint: "Mengoreksi kategori pada tanggal transaksi asal tanpa membuat uang keluar atau masuk lagi. Riwayat koreksi tetap tersimpan.",
      fields: [
        date,
        sel(
          "sourceId",
          "Pengeluaran yang dikoreksi",
          s.operations
            .filter(
              (o) =>
                o.type === "cash" &&
                !o.reversedBy &&
                s.ledger.filter((e) => e.source === o.id).length === 1 &&
                s.ledger.some(
                  (e) =>
                    e.source === o.id &&
                    e.amount < 0 &&
                    ["expense", "withdrawal"].includes(cashCategory(s, e)),
                ),
            )
            .map((o) => {
              const e = s.ledger.find((e) => e.source === o.id)!;
              return {
                value: o.id,
                label: `${dateLabel(e.date)} · ${e.description} · ${rupiah(-e.amount)}`,
              };
            }),
        ),
        sel("reclassifyTo", "Kategori yang benar", [
          { value: "expense", label: "Biaya operasional" },
          { value: "withdrawal", label: "Penarikan pemilik" },
        ]),
        t("reason", "Alasan koreksi", "Perbaikan kategori pengeluaran"),
      ],
    },
    reverseCash: {
      title: "Balikkan transaksi kas",
      hint: "Membuat entri berlawanan pada tanggal koreksi. Transaksi asal tetap tersimpan dan tidak dihapus. Tersedia untuk kas manual dan transfer.",
      fields: [
        date,
        sel(
          "sourceId",
          "Transaksi sumber",
          s.operations
            .filter(
              (o) => ["cash", "transfer"].includes(o.type) && !o.reversedBy,
            )
            .map((o) => ({
              value: o.id,
              label: `${dateLabel(o.date)} · ${s.ledger.find((e) => e.source === o.id)?.description ?? o.type}`,
            })),
        ),
        t("reason", "Alasan koreksi"),
      ],
    },
    directSale: {
      title: "Catat penjualan langsung",
      hint: "Penjualan sederhana dari stok siap jual. Selisih yang belum diterima menjadi piutang pelanggan.",
      fields: [
        date,
        t("customer", "Nama pelanggan"),
        m(
          "amountReceived",
          "Pembayaran diterima sekarang (Rp)",
          initial.orderId &&
            s.orders?.some(
              (o) => o.id === initial.orderId && o.fulfillment === "sale",
            )
            ? orderProgress(
                s,
                s.orders.find((o) => o.id === initial.orderId)!,
              ).lines.reduce((n, l) => n + l.remaining * l.price, 0)
            : 0,
        ),
        {
          ...sel("accountId", "Akun penerima", accounts, true),
          default: settlementAccount,
        },
      ],
    },
  };
  return (
    configs[kind] ?? { title: "Tindakan tidak tersedia", fields: [], hint: "" }
  );
}
export function CommandButton({
  kind,
  state,
  label,
  initial = {},
  variant = "default",
  small = false,
}: {
  kind: string;
  state: State;
  label: string;
  initial?: Record<string, unknown>;
  variant?: "default" | "secondary" | "ghost" | "destructive";
  small?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const restoreMenuFocus = useActionMenuFocus();
  const router = useRouter();
  function changeOpen(value: boolean) {
    setOpen(value);
    if (!value) router.refresh();
  }
  if (kind === "recurringRule")
    return (
      <RuleButton
        state={state}
        initial={initial}
        label={label}
        variant={variant}
      />
    );
  if (kind === "recurringPay" || kind === "debtPayment")
    return (
      <PaymentButton
        state={state}
        ruleId={initial.ruleId as string | undefined}
        debtId={initial.debtId as string | undefined}
        chargeDate={initial.chargeDate as string | undefined}
        amount={initial.amount as number | undefined}
        variant={variant}
      />
    );
  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Button variant={variant} className={small ? "button-small" : ""}>
          {variant === "default" && /^(Tambah|Buat)/.test(label) && (
            <Plus size={16} />
          )}{" "}
          {label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          onCloseAutoFocus={restoreMenuFocus}
          className="dialog-content"
          aria-describedby="command-description"
        >
          <CommandEditor
            key={open ? "open" : "closed"}
            kind={kind}
            state={state}
            initial={initial}
            onClose={() => changeOpen(false)}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function CommandEditor({
  kind,
  state: s,
  initial,
  onClose,
}: {
  kind: string;
  state: State;
  initial: Record<string, unknown>;
  onClose: () => void;
}) {
  const config = formConfig(kind, s, initial),
    key = useRef(crypto.randomUUID());
  const [orderId, setOrderId] = useState(String(initial.orderId ?? ""));
  const selectedOrder = ["delivery", "directSale"].includes(kind)
    ? s.orders?.find((o) => o.id === orderId)
    : undefined;
  const orderReceipt = kind === "receipt" && Boolean(initial.orderId);
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(
      config.fields.map((f) => [
        f.key,
        initial[f.key] ??
          f.default ??
          (f.type === "checkbox"
            ? false
            : f.type === "select" && !f.optional
              ? (f.options?.[0]?.value ?? "")
              : ""),
      ]),
    ),
  );
  const [lines, setLines] = useState<Line[]>(() => {
      const prepared = (initial.purchasePlan ??
        initial.inputs ??
        initial.productLines ??
        initial.lines ?? [{}]) as Line[];
      if (
        ["delivery", "deliveryCorrection", "directSale"].includes(kind) &&
        prepared.some((l) => l.lotId)
      ) {
        if (
          prepared.some(
            (l) =>
              l.qty === "" ||
              l.qty === undefined ||
              l.price === "" ||
              l.price === undefined,
          )
        )
          return prepared.map(({ lotId, ...line }) => ({
            ...line,
            productId:
              line.productId ??
              s.lots.find((l) => l.id === lotId)?.productId ??
              "",
          }));
        return combineProductLines(
          s,
          prepared as { lotId: string; qty: number; price: number }[],
        );
      }
      return kind === "purchase"
        ? prepareDailyPurchaseLines(s, prepared)
        : prepared;
    }),
    [outputs, setOutputs] = useState<Line[]>(
      (initial.outputs ?? [{}]) as Line[],
    ),
    [dispositions, setDispositions] = useState<Record<string, Line>>(() =>
      kind === "reconcile" && Array.isArray(initial.lines)
        ? Object.fromEntries(initial.lines.map((l) => [l.lineId, l]))
        : {},
    );
  const usesTargets =
    kind === "production" &&
    initial.targetStock !== false &&
    !(initial.draftId && initial.targetStock === undefined);
  const targetInputs = outputs
    .filter((output) => output.productId)
    .map((output) => ({
      productId: String(output.productId),
      qty: Number(output.qty) || 0,
      expectedReady: productStock(
        s,
        String(output.productId),
        String(values.date || today()),
      ).available,
    }));
  const targetRows = usesTargets
    ? productionTargets(s, targetInputs, String(values.date || today()))
    : [];
  const [prices, setPrices] = useState<Record<string, number>>(
    (initial.prices as Record<string, number>) ?? {},
  );
  const initialDeduction = initial.deduction as
    { ruleId?: string; amount?: number; chargeDate?: string } | undefined;
  const [deductionEnabledOverride, setDeductionEnabled] = useState<
      boolean | undefined
    >(initialDeduction ? true : undefined),
    [deductionRuleId, setDeductionRuleId] = useState(
      initialDeduction?.ruleId ?? "",
    ),
    [deductionAmountOverride, setDeductionAmount] = useState<
      number | undefined
    >(initialDeduction?.amount),
    [deductionDateOverride, setDeductionDate] = useState<string | undefined>(
      initialDeduction?.chargeDate,
    );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [review, setReview] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ block: "start" });
      errorRef.current?.focus({ preventScroll: true });
    }
  }, [error]);
  const delivery = s.deliveries.find((d) => d.id === values.deliveryId);
  const deductionOutlet =
    kind === "reconcile"
      ? delivery?.outletId
      : kind === "receipt"
        ? values.outletId
        : undefined;
  const deductionRules = s.recurringRules.filter(
    (r) =>
      !orderReceipt &&
      r.status === "active" &&
      r.method === "outlet_offset" &&
      r.outletId === deductionOutlet,
  );
  const usesGross =
    initial.receiptBasis !== "net" &&
    !(
      initial.receiptBasis === undefined &&
      (initial.draftId || initialDeduction)
    );
  const enteredReceipt = Number(
    (kind === "reconcile" ? values.receipt : values.amount) || 0,
  );
  const deductionDate =
    deductionDateOverride ??
    String(
      (kind === "reconcile" ? values.receiptDate : values.date) || today(),
    );
  const suggestedDeduction = orderReceipt
    ? undefined
    : suggestedOutletDeduction(
        s,
        deductionOutlet ? String(deductionOutlet) : undefined,
        deductionDate,
        enteredReceipt > 0 ? (usesGross ? enteredReceipt : Infinity) : 0,
        deductionRuleId,
      );
  const selectedDeduction =
    deductionRules.find((r) => r.id === deductionRuleId) ??
    suggestedDeduction?.rule ??
    deductionRules[0];
  const deductionEnabled =
    deductionEnabledOverride ?? Boolean(suggestedDeduction);
  const deductionAmount =
    deductionAmountOverride ?? suggestedDeduction?.amount ?? 0;
  const deductionToPost =
    deductionEnabled && selectedDeduction ? deductionAmount : 0;
  const netReceiptPreview = usesGross
    ? Math.max(0, enteredReceipt - deductionToPost)
    : enteredReceipt;
  const displayFields = config.fields.map((field) =>
    usesGross &&
    deductionRules.length > 0 &&
    ((kind === "receipt" && field.key === "amount") ||
      (kind === "reconcile" && field.key === "receipt"))
      ? { ...field, label: "Setoran sebelum potongan (Rp)" }
      : kind === "directSale" &&
          selectedOrder?.kind === "outlet" &&
          field.key === "customer"
        ? {
            ...field,
            key: "outletId",
            label: "Lapak pemesan",
            type: "select" as const,
            options: s.outlets.map((o) => ({ value: o.id, label: o.name })),
          }
        : kind === "directSale" &&
            field.key === "accountId" &&
            Number(values.amountReceived) > 0
          ? { ...field, optional: false }
          : field,
  );
  function set(key: string, value: unknown) {
    setError("");
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(key === "deliveryId"
        ? {
            salesDate:
              s.deliveries.find((d) => d.id === value)?.date ?? today(),
          }
        : {}),
    }));
    if (key === "deliveryId") setDispositions({});
    if (key === "deliveryId" || key === "outletId") {
      setDeductionEnabled(undefined);
      setDeductionAmount(undefined);
      setDeductionDate(undefined);
      setDeductionRuleId("");
    }
    if (key === "outletId" && kind === "delivery") {
      const outlet = s.outlets.find((o) => o.id === value);
      setLines((items) =>
        items.map((line) => {
          const product = s.products.find((p) => p.id === line.productId);
          return product
            ? { ...line, price: outlet?.prices[product.id] ?? product.price }
            : line;
        }),
      );
    }
    setReview(false);
  }
  function updateDisposition(
    lineId: string,
    outstanding: number,
    key: string,
    value: string | number | boolean,
  ) {
    setDispositions((current) => {
      const next = { ...current[lineId], [key]: value };
      if (next.complete) {
        next.remaining = 0;
        try {
          next.sold = completeReport(
            outstanding,
            Number(next.returned ?? 0),
            Number(next.damaged ?? 0),
          ).sold;
        } catch {
          next.sold = 0;
        }
      }
      return { ...current, [lineId]: next };
    });
    setReview(false);
  }
  const stockState = useMemo(
    () =>
      kind === "deliveryCorrection"
        ? stockForDeliveryEdit(s, String(initial.deliveryId))
        : s,
    [kind, s, initial.deliveryId],
  );
  const productOptions = stockState.products
    .filter(
      (p) =>
        p.active &&
        productReadyQty(stockState, p.id, String(values.date || today())) > 0,
    )
    .map((p) => ({
      value: p.id,
      label: `${p.name} · ${number(productReadyQty(stockState, p.id, String(values.date || today())))} ${p.unit} siap`,
    }));
  const needsStock = ["delivery", "deliveryCorrection", "directSale"].includes(
    kind,
  );
  const stockUnavailable = needsStock && productOptions.length === 0;
  const materialsUnavailable = kind === "purchase" && s.materials.length === 0;
  const stockIssues = needsStock
    ? productSelectionIssues(
        stockState,
        lines
          .filter(
            (line) =>
              line.productId && line.qty !== undefined && line.qty !== "",
          )
          .map((line) => ({
            productId: String(line.productId),
            qty: Number(line.qty),
          })),
        String(values.date || today()),
      )
    : [];
  function field(f: Field, value: unknown, onChange: (v: unknown) => void) {
    const inputId = `form-${f.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
    const description =
      [f.hint ? `${inputId}-hint` : "", f.error ? `${inputId}-error` : ""]
        .filter(Boolean)
        .join(" ") || undefined;
    if (f.type === "checkbox")
      return (
        <label key={f.key} className="checkbox-field">
          <input
            id={inputId}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span>{f.label}</span>
        </label>
      );
    return (
      <label key={f.key} className="form-field" htmlFor={inputId}>
        <span>
          {f.label}
          {f.optional && <small> · opsional</small>}
        </span>
        {f.type === "select" ? (
          <select
            id={inputId}
            disabled={
              (Boolean(selectedOrder) ||
                kind === "deliveryCorrection" ||
                orderReceipt) &&
              f.key === "outletId"
            }
            aria-label={f.label}
            value={String(value ?? "")}
            required={!f.optional}
            aria-invalid={Boolean(f.error)}
            aria-describedby={description}
            onInvalid={(event) => {
              if (event.currentTarget.validity.valueMissing)
                event.currentTarget.setCustomValidity(
                  "Pilih salah satu pilihan terlebih dahulu.",
                );
            }}
            onChange={(e) => {
              e.currentTarget.setCustomValidity("");
              onChange(e.target.value);
            }}
          >
            <option value="">
              {f.optional ? "Belum diisi / tidak digunakan" : "Pilih…"}
            </option>
            {f.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : f.type === "textarea" ? (
          <textarea
            id={inputId}
            aria-label={f.label}
            value={String(value ?? "")}
            onChange={(e) => onChange(e.target.value)}
            maxLength={2000}
          />
        ) : (
          <input
            id={inputId}
            readOnly={
              (Boolean(selectedOrder) &&
                ["customer", "price"].includes(f.key)) ||
              (kind === "deliveryCorrection" && f.key === "date")
            }
            aria-label={f.label}
            type={f.type ?? "text"}
            inputMode={
              f.type === "number"
                ? "numeric"
                : f.key.includes("qty")
                  ? "decimal"
                  : undefined
            }
            min={f.type === "number" ? (f.min ?? 0) : undefined}
            step={f.type === "number" ? 1 : undefined}
            maxLength={f.type === "text" || !f.type ? 120 : undefined}
            required={!f.optional}
            aria-invalid={Boolean(f.error)}
            aria-describedby={description}
            value={String(value ?? "")}
            onChange={(e) =>
              onChange(
                f.type === "number"
                  ? e.target.value === ""
                    ? ""
                    : Number(e.target.value)
                  : e.target.value,
              )
            }
          />
        )}
        {f.hint && <small id={`${inputId}-hint`}>{f.hint}</small>}
        {f.error && (
          <small className="field-error" id={`${inputId}-error`}>
            {f.error}
          </small>
        )}
      </label>
    );
  }
  function lineEditor(
    title: string,
    items: Line[],
    setItems: (v: Line[]) => void,
    fields: Field[],
  ) {
    return (
      <section className="line-editor">
        <div className="section-title">
          <h3>{title}</h3>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setItems([...items, {}]);
              setError("");
              setReview(false);
            }}
          >
            <Plus size={14} />
            Tambah baris
          </Button>
        </div>
        {items.map((line, i) => (
          <fieldset key={i} className="line-item">
            <legend>
              Item {i + 1}
              {line.templateName ? ` · ${line.templateName}` : ""}
            </legend>
            <div className="form-grid">
              {fields.map((f) =>
                field(
                  {
                    ...f,
                    key: `${title}-${i}-${f.key}`,
                    ...(needsStock && f.key === "qty"
                      ? {
                          error: stockIssues.find(
                            (issue) => issue.productId === line.productId,
                          )?.message,
                        }
                      : {}),
                  },
                  line[f.key] ?? f.default ?? "",
                  (v) => {
                    setError("");
                    const lot =
                      f.key === "lotId"
                        ? s.lots.find((l) => l.id === v)
                        : undefined;
                    const product = s.products.find(
                      (p) =>
                        p.id ===
                        (needsStock && f.key === "productId"
                          ? v
                          : lot?.productId),
                    );
                    const outlet = s.outlets.find(
                      (o) => o.id === values.outletId,
                    );
                    setItems(
                      items.map((l, j) =>
                        i === j
                          ? kind === "purchase"
                            ? updateDailyPurchaseLine(
                                s,
                                l,
                                f.key,
                                v as string | number | boolean,
                              )
                            : {
                                ...l,
                                [f.key]: v as string | number | boolean,
                                ...(product
                                  ? {
                                      price:
                                        selectedOrder?.lines.find(
                                          (line) =>
                                            line.productId === product.id,
                                        )?.price ??
                                        ([
                                          "delivery",
                                          "deliveryCorrection",
                                        ].includes(kind)
                                          ? (outlet?.prices[product.id] ??
                                            product.price)
                                          : product.price),
                                    }
                                  : {}),
                              }
                          : l,
                      ),
                    );
                    setReview(false);
                  },
                ),
              )}
            </div>
            {items.length > 1 && (
              <button
                className="text-danger remove-line"
                type="button"
                aria-label={`Hapus item ${i + 1}`}
                onClick={() => {
                  setItems(items.filter((_, j) => j !== i));
                  setError("");
                  setReview(false);
                }}
              >
                <Trash2 size={14} />
                Hapus baris
              </button>
            )}
          </fieldset>
        ))}
      </section>
    );
  }
  function asLines(items: Line[], keys: Field[]) {
    return items.map((l) =>
      Object.fromEntries(keys.map((f) => [f.key, l[f.key] ?? f.default ?? ""])),
    );
  }
  const purchaseFields: Field[] = [
    {
      key: "materialId",
      label: "Bahan",
      type: "select",
      options: s.materials.map((m) => ({
        value: m.id,
        label: `${m.name} (${m.unit})`,
      })),
    },
    {
      key: "qty",
      label: "Jumlah dibeli",
      default: "0",
    },
    {
      key: "amount",
      label: "Total biaya baris (Rp)",
      type: "number",
      default: 0,
    },
  ];
  const templateMaterialFields: Field[] = [
    { key: "name", label: "Nama bahan" },
    { key: "unit", label: "Satuan stok" },
    {
      key: "referencePrice",
      label: "Harga acuan per unit (Rp)",
      type: "number",
    },
  ];
  const outputFields: Field[] = [
    {
      key: "productId",
      label: "Produk hasil",
      type: "select",
      options: s.products
        .filter((p) => p.active)
        .map((p) => ({ value: p.id, label: `${p.name} (${p.unit})` })),
    },
    {
      key: "qty",
      label: usesTargets
        ? "Target stok siap (unit jual)"
        : "Hasil aktual (unit jual)",
      type: "number",
      min: 1,
    },
    {
      key: "expiresOn",
      label: "Produksi baru layak jual sampai",
      type: "date",
      default: today(),
    },
  ];
  const stockFields: Field[] = [
    {
      key: "productId",
      label: "Produk",
      type: "select",
      options: productOptions,
    },
    { key: "qty", label: "Jumlah unit jual", type: "number" },
    { key: "price", label: "Harga setoran per unit (Rp)", type: "number" },
  ];
  function payload() {
    const c: Record<string, unknown> = {
      type: kind,
      date: today(),
      ...initial,
      ...values,
      key: key.current,
    };
    if (kind === "correctOpeningMaterial" || kind === "recoverOpeningMaterial")
      c.type = "openingMaterial";
    if (kind === "correctProductionStock") c.type = "openingStock";
    if (kind === "recoverLegacyReturns") c.type = "openingStock";
    if (kind === "cashCategory") {
      c.type = "reverseCash";
      const entry = s.ledger.find((e) => e.source === c.sourceId);
      c.expectedCategory = entry ? cashCategory(s, entry) : undefined;
    }
    if (kind === "accountEdit") {
      c.type = "account";
      c.opening = 0;
    }
    if (kind === "accountArchive" || kind === "accountRestore") {
      c.type = "accountPolicy";
      c.archived = kind === "accountArchive";
    }
    if (kind === "pocketArchive" || kind === "pocketRestore") {
      c.type = "pocket";
      c.archived = kind === "pocketArchive";
      c.amount = 0;
    }
    if (kind === "pocket") delete c.archived;
    if (kind === "correctReceiptDeduction") {
      c.type = "recurringPay";
      c.confirmDate = false;
    }
    for (const f of config.fields)
      if (f.optional && (c[f.key] === "" || c[f.key] === undefined)) {
        if (
          [
            "dueDate",
            "debtId",
            "pocketId",
            "note",
            "terms",
            "criticalReason",
            "contact",
            "schedule",
            "anchorDate",
            "outletId",
          ].includes(f.key)
        )
          c[f.key] = "";
        else delete c[f.key];
      }
    if (kind === "recurringRule" && c.weekday !== undefined)
      c.weekday = Number(c.weekday);
    if (kind === "outlet") c.prices = prices;
    if (["reconcile", "receipt"].includes(kind)) {
      c.receiptBasis = usesGross ? "gross" : "net";
      if (kind === "receipt") c.autoAllocate = true;
      if (deductionEnabled && selectedDeduction)
        c.deduction = {
          ruleId: selectedDeduction.id,
          amount: deductionAmount,
          chargeDate: deductionDate,
        };
      else delete c.deduction;
    }
    if (kind === "purchase") {
      Object.assign(c, buildDailyPurchase(s, lines), {
        purchasePlan: lines,
      });
      delete c.materialCounts;
      delete c.checkRemainders;
    }
    if (kind === "purchase") delete c.supplier;
    if (kind === "templateMaterials")
      c.items = asLines(lines, templateMaterialFields);
    if (kind === "production") {
      c.targetStock = usesTargets;
      c.quantityOnly = true;
      c.inputs = [];
      c.directCost = 0;
      c.estimated = true;
      c.outputs = asLines(outputs, outputFields);
      if (usesTargets)
        c.outputs = (c.outputs as Record<string, unknown>[]).map((output) => ({
          ...output,
          expectedReady: productStock(
            s,
            String(output.productId),
            String(c.date),
          ).available,
        }));
    }
    if (needsStock) {
      c.lines = [];
      c.productLines = asLines(lines, stockFields);
    }
    if (kind === "deliveryCorrection") c.date = today();
    if (kind === "delivery" || kind === "directSale") {
      if (orderId) c.orderId = orderId;
      else delete c.orderId;
    }
    if (kind === "directSale") {
      if (
        selectedOrder?.kind === "outlet" &&
        selectedOrder.fulfillment === "sale"
      )
        c.outletId = selectedOrder.outletId;
      else delete c.outletId;
    }
    if (kind === "reconcile") {
      c.returnPolicy = "next_day";
      delete c.reuseReturns;
      c.lines = delivery?.lines
        .filter((l) => remainingQty(l) > 0)
        .map((l) => ({
          lineId: l.id,
          sold: 0,
          returned: 0,
          damaged: 0,
          remaining: remainingQty(l),
          ...dispositions[l.id],
          saleable: true,
          returnedExpiresOn: undefined,
        }));
    }
    if (kind === "rules")
      c.weights = [0, 1, 2, 3, 4].map((i) => Number(c[`weight${i}`]));
    if (kind === "debt")
      for (const factor of [
        "operatingImpact",
        "risk",
        "interestFactor",
        "commitment",
      ])
        c[factor] =
          values[factor] === "" || values[factor] === undefined
            ? null
            : Number(values[factor]);
    return c;
  }
  const revenuePreview =
    delivery?.lines.reduce(
      (n, l) => n + Number(dispositions[l.id]?.sold ?? 0) * l.price,
      0,
    ) ?? 0;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (kind === "accountArchive") {
      const account = s.accounts.find((a) => a.id === initial.accountId);
      const issue = account
        ? accountArchiveReason(s, account)
        : "Akun tidak ditemukan.";
      if (issue) {
        setError(issue);
        return;
      }
    }
    if (stockUnavailable || materialsUnavailable) return;
    if (usesTargets) {
      try {
        validateProductionTargets(
          s,
          targetInputs,
          String(values.date || today()),
        );
      } catch (error) {
        setError(
          error instanceof Error ? error.message : "Periksa target produksi.",
        );
        setReview(false);
        return;
      }
    }
    if (["reconcile", "receipt"].includes(kind)) {
      try {
        if (deductionEnabled && selectedDeduction && deductionAmount <= 0)
          throw new Error("Isi nominal potongan lebih dari nol.");
        settlementCash(
          enteredReceipt,
          deductionToPost,
          usesGross ? "gross" : "net",
        );
      } catch (error) {
        setError(
          error instanceof Error ? error.message : "Periksa potongan setoran.",
        );
        setReview(false);
        return;
      }
    }
    if (kind === "correctProductionStock") {
      const detail = productionStockCorrection(
          s,
          String(initial.correctLotId ?? ""),
        ),
        qty = Number(values.qty);
      const issue = !detail.eligible
        ? detail.reason
        : qty < detail.minimum
          ? `Jumlah produksi minimal ${detail.minimum}, karena sebagian barang sudah keluar dari gudang.`
          : qty === detail.lot?.qty
            ? "Jumlah belum berubah. Isi jumlah produksi yang benar."
            : "";
      if (issue) {
        setError(issue);
        setReview(false);
        return;
      }
    }
    if (stockIssues.length) {
      setError(stockIssues[0].message);
      setReview(false);
      return;
    }
    if (kind === "purchase") {
      try {
        buildDailyPurchase(s, lines);
      } catch (error) {
        setError(
          error instanceof Error ? error.message : "Periksa isian pembelian.",
        );
        return;
      }
    }
    if (!review) {
      setReview(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload()),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Gagal menyimpan.");
        setReview(false);
        return;
      }
      setSuccess(
        kind === "deliveryCorrection"
          ? "Pengiriman dan stok siap sudah diperbarui. Rincian sebelum dan sesudah koreksi tersimpan dalam riwayat."
          : kind === "correctReceiptDeduction"
            ? "Potongan tersimpan. Kas diterima sudah dikoreksi tanpa menghapus setoran asal; tanggungan terkait juga diperbarui."
            : kind === "correctProductionStock"
              ? "Jumlah hasil produksi dan stok siap sudah diperbarui. Pengiriman, setoran dan catatan awal tetap tersimpan."
              : kind === "correctOpeningMaterial"
                ? "Koreksi tersimpan. Saldo stok bahan sudah diperbarui; catatan awal tetap ada dalam riwayat."
                : kind === "recoverOpeningMaterial"
                  ? "Riwayat stok awal dipulihkan. Jumlah dan nilai stok tetap sama."
                  : kind === "templateMaterials"
                    ? "Bahan terdaftar tanpa menambah stok. Tekan Selesai, lalu buka Pembelian dari template untuk mencatat belanja."
                    : kind === "recoverLegacyReturns"
                      ? "Retur lama sudah terbaca sebagai stok siap. Jumlah barang, penjualan, dan setoran tetap."
                      : `Tersimpan. Referensi ${result.sourceId.slice(0, 8)}${result.duplicate ? " (pengiriman sebelumnya telah diterima)" : ""}.`,
      );
    } catch {
      setError(
        "Gagal menyimpan. Data input tetap tersedia. Periksa koneksi lalu coba lagi.",
      );
      setReview(false);
    } finally {
      setBusy(false);
    }
  }
  const canDraft = [
    "purchase",
    "production",
    "delivery",
    "reconcile",
    "receipt",
    "cash",
    "transfer",
    "directSale",
    "debt",
    "debtPayment",
  ].includes(kind);
  async function saveDraft() {
    setBusy(true);
    setError("");
    try {
      const data = payload();
      delete data.key;
      delete data.draftId;
      const response = await fetch("/api/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "draft",
          key: crypto.randomUUID(),
          date: today(),
          id: initial.draftId,
          kind,
          payload: data,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error);
        return;
      }
      setSuccess(
        `Draf tersimpan. Referensi ${result.sourceId.slice(0, 8)}. Stok dan kas belum berubah.`,
      );
    } catch {
      setError("Gagal menyimpan draf. Periksa koneksi lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="dialog-header">
        <div>
          <Dialog.Title>
            {selectedOrder?.fulfillment === "sale"
              ? "Serahkan pesanan"
              : config.title}
          </Dialog.Title>
          <Dialog.Description id="command-description">
            Lengkapi data, lalu cek ulang sebelum menyimpan.
          </Dialog.Description>
        </div>
        <Dialog.Close asChild>
          <button
            className="icon-button"
            aria-label="Tutup formulir"
            disabled={busy}
          >
            <X size={20} />
          </button>
        </Dialog.Close>
      </div>
      {success ? (
        <div className="success-result" role="status">
          <CheckCircle2 size={36} />
          <h3>Pencatatan berhasil</h3>
          <p>{success}</p>
          <Button onClick={onClose}>Selesai</Button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="dialog-body">
            {error && (
              <div
                className="alert alert-danger"
                role="alert"
                ref={errorRef}
                tabIndex={-1}
              >
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}
            {kind === "accountArchive" && (
              <p className="inline-note">
                {s.accounts.find((a) => a.id === initial.accountId)?.name} ·{" "}
                {accountArchiveReason(
                  s,
                  s.accounts.find((a) => a.id === initial.accountId),
                ) ||
                  "Saldo Rp0. Akun akan disembunyikan dari daftar aktif; riwayat tetap tersedia."}
              </p>
            )}
            {kind === "pocketArchive" && (
              <p className="inline-note">
                {String(initial.name)}: alokasi{" "}
                {rupiah(Number(initial.expectedAmount) || 0)} akan dilepaskan ke
                akun sumber.
              </p>
            )}
            {kind === "correctReceiptDeduction" &&
              (() => {
                const receipt = s.receipts.find(
                    (item) => item.id === initial.fromReceiptId,
                  ),
                  before = receipt ? receiptNet(s, receipt.id) : 0;
                return (
                  <div className="alert alert-info">
                    <span>
                      <strong>
                        {
                          s.outlets.find(
                            (outlet) => outlet.id === receipt?.outletId,
                          )?.name
                        }{" "}
                        · {dateLabel(receipt?.date ?? "")}
                      </strong>
                      <br />
                      Tercatat {rupiah(before)}; potongan{" "}
                      {rupiah(Number(values.amount) || 0)}; kas yang benar{" "}
                      {rupiah(before - (Number(values.amount) || 0))}.<br />
                      Koreksi memakai akun{" "}
                      {
                        s.accounts.find(
                          (account) => account.id === receipt?.accountId,
                        )?.name
                      }
                      . Pastikan ini sesuai uang yang benar-benar diterima.
                    </span>
                  </div>
                );
              })()}
            {kind === "templateMaterials" && (
              <div className="alert alert-info">
                <span>
                  <strong>
                    Bahan dari template: {String(initial.templateTitle ?? "")}
                  </strong>
                  <br />
                  Daftar bahan belum tersedia. Periksa satuan tiap bahan sebelum
                  menyimpan. Satuan awal “unit” bisa diganti sesuai catatan
                  Anda; tidak ada konversi otomatis.
                </span>
              </div>
            )}
            {kind === "correctProductionStock" &&
              (() => {
                const detail = productionStockCorrection(
                    s,
                    String(initial.correctLotId ?? ""),
                  ),
                  product = s.products.find(
                    (item) => item.id === detail.lot?.productId,
                  ),
                  ready =
                    (detail.lot?.ready ?? 0) +
                    Number(values.qty) -
                    (detail.lot?.qty ?? 0);
                return (
                  <div className="alert alert-info">
                    <span>
                      <strong>
                        {product?.name} · lot{" "}
                        {String(initial.correctLotId ?? "").slice(0, 8)}
                      </strong>
                      <br />
                      Jumlah tercatat {number(detail.lot?.qty ?? 0)}{" "}
                      {product?.unit}; stok siap{" "}
                      {number(detail.lot?.ready ?? 0)} {product?.unit}.
                      <br />
                      {Number.isInteger(ready) && ready >= 0
                        ? `Stok siap setelah koreksi: ${number(ready)} ${product?.unit}.`
                        : `Jumlah minimal ${detail.minimum}, karena sebagian barang sudah keluar.`}
                    </span>
                  </div>
                );
              })()}
            {kind === "recoverLegacyReturns" && (
              <p className="alert alert-info">
                {
                  legacyReturnRecovery(
                    s,
                    String(initial.recoverReturnLotId),
                    String(values.date || today()),
                  ).qty
                }{" "}
                unit retur lama akan dipulihkan rinciannya. Tidak menambah
                barang atau mengubah transaksi lama.
              </p>
            )}
            {kind === "purchase" &&
              typeof initial.templateTitle === "string" && (
                <div className="alert alert-info">
                  <div>
                    <strong>Dari template: {initial.templateTitle}</strong>
                    <p>
                      Template mengisi daftar bahan, jumlah dan biaya rencana
                      untuk tanggal belanja ini. Sesuaikan dengan pembelian
                      aktual. Jika tidak membeli suatu bahan, isi jumlah dan
                      biaya 0 atau hapus barisnya.
                    </p>
                    {Array.isArray(initial.templateWarnings) &&
                      initial.templateWarnings.length > 0 && (
                        <ul>
                          {initial.templateWarnings.map((warning, index) => (
                            <li key={index}>{String(warning)}</li>
                          ))}
                        </ul>
                      )}
                  </div>
                </div>
              )}
            {kind === "correctOpeningMaterial" &&
              (() => {
                const current = openingMaterialCorrection(
                  s,
                  String(initial.correctSourceId ?? ""),
                );
                return (
                  <div className="alert alert-info">
                    <span>
                      <strong>{current.material?.name}</strong>
                      <br />
                      Stok saat ini {number(current.material?.qty ?? "0")}{" "}
                      {current.material?.unit} · nilai{" "}
                      {rupiah(current.material?.value ?? 0)}. Isi jumlah dan
                      nilai total penggantinya.
                    </span>
                  </div>
                );
              })()}
            {kind === "recoverOpeningMaterial" && (
              <div className="alert alert-info">
                <span>
                  <strong>
                    {
                      s.materials.find(
                        (material) => material.id === initial.materialId,
                      )?.name
                    }
                  </strong>
                  <br />
                  Saldo tersimpan {number(String(initial.qty ?? "0"))}{" "}
                  {
                    s.materials.find(
                      (material) => material.id === initial.materialId,
                    )?.unit
                  }{" "}
                  · {rupiah(Number(initial.value ?? 0))}. Pilih tanggal stok
                  awal yang benar; pemulihan tidak mengubah saldo ini.
                </span>
              </div>
            )}
            {kind === "openingMaterial" && (
              <p className="inline-note">
                Gunakan sekali untuk bahan yang sudah tersedia saat mulai
                mencatat. Bahan yang baru dibeli dicatat melalui Catat
                pembelian.
              </p>
            )}
            <div className="form-grid">
              {displayFields.map((f) =>
                field(f, values[f.key], (v) => set(f.key, v)),
              )}
            </div>
            {(kind === "delivery" || kind === "directSale") &&
              Array.isArray(s.orders) &&
              (kind === "directSale" ||
                s.orders.some(
                  (o) =>
                    o.kind === "outlet" &&
                    o.fulfillment !== "sale" &&
                    o.status === "open",
                )) && (
                <label className="form-field order-source">
                  <span>Pesanan terkait · opsional</span>
                  <select
                    value={orderId}
                    onChange={(e) => {
                      const id = e.target.value,
                        order = s.orders.find((o) => o.id === id);
                      setOrderId(id);
                      setReview(false);
                      setError("");
                      if (order) {
                        setValues((v) => ({
                          ...v,
                          outletId: order.outletId,
                          customer: order.customer,
                          note: order.note,
                          amountReceived:
                            order.fulfillment === "sale"
                              ? orderProgress(s, order).lines.reduce(
                                  (n, l) => n + l.remaining * l.price,
                                  0,
                                )
                              : 0,
                        }));
                        const prepared = prepareOrderFulfillment(
                          s,
                          order,
                          String(values.date || today()),
                        );
                        setLines(
                          prepared.length
                            ? combineProductLines(s, prepared)
                            : [{}],
                        );
                      } else {
                        setValues((v) => ({ ...v, amountReceived: 0 }));
                        setLines([{}]);
                      }
                    }}
                  >
                    <option value="">
                      {kind === "delivery"
                        ? "Pengiriman biasa"
                        : "Penjualan tanpa pesanan"}
                    </option>
                    {s.orders
                      .filter(
                        (o) =>
                          (kind === "delivery"
                            ? o.kind === "outlet" && o.fulfillment !== "sale"
                            : o.kind === "direct" ||
                              o.fulfillment === "sale") &&
                          o.status === "open" &&
                          orderProgress(s, o).remaining > 0,
                      )
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.kind === "direct"
                            ? o.customer
                            : s.outlets.find((x) => x.id === o.outletId)
                                ?.name}{" "}
                          · {dateLabel(o.dueDate)} · sisa{" "}
                          {orderProgress(s, o).remaining}
                        </option>
                      ))}
                  </select>
                  {selectedOrder && (
                    <small>
                      {orderProgress(s, selectedOrder)
                        .lines.map(
                          (l) =>
                            `${s.products.find((p) => p.id === l.productId)?.name}: sisa ${l.remaining}`,
                        )
                        .join(" · ")}
                      {selectedOrder.fulfillment === "sale"
                        ? ". Seluruh jumlah pesanan diserahkan dan langsung terjual; harga mengikuti pesanan."
                        : ". Jumlah boleh sebagian; harga mengikuti pesanan lama."}
                    </small>
                  )}
                </label>
              )}
            {deductionRules.length > 0 && (
              <section className="deduction-panel">
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={deductionEnabled}
                    onChange={(e) => {
                      setDeductionEnabled(e.target.checked);
                      setReview(false);
                    }}
                  />
                  <span>Potong tanggungan otomatis dari setoran toko</span>
                </label>
                {deductionEnabled && (
                  <>
                    <p className="subtle">
                      {usesGross
                        ? "Isi jumlah sebelum potongan. Kas yang dicatat adalah jumlah tersebut dikurangi potongan di bawah."
                        : "Draf lama memakai kas neto yang benar-benar diterima; kolom setoran tidak dikurangi lagi."}{" "}
                      Potongan juga mengurangi tanggungan dan tagihan toko.
                    </p>
                    <div className="form-grid">
                      <label className="form-field">
                        <span>Tanggungan yang dipotong</span>
                        <select
                          value={selectedDeduction?.id ?? ""}
                          onChange={(e) => {
                            setDeductionRuleId(e.target.value);
                            setDeductionAmount(undefined);
                            setReview(false);
                          }}
                        >
                          {deductionRules.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} · {rupiah(r.amount)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="form-field">
                        <span>Potongan setoran (Rp)</span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          max={selectedDeduction?.amount}
                          value={deductionAmount}
                          onChange={(e) => {
                            setDeductionAmount(Number(e.target.value));
                            setReview(false);
                          }}
                        />
                      </label>
                      <label className="form-field">
                        <span>Tanggal tanggungan yang dipotong</span>
                        <input
                          type="date"
                          value={deductionDate}
                          required
                          onChange={(e) => {
                            setDeductionDate(e.target.value);
                            setReview(false);
                          }}
                        />
                      </label>
                    </div>
                    <p className="inline-note">
                      Potongan nonkas {rupiah(deductionAmount)} · realisasi
                      hanya setelah konfirmasi server.
                    </p>
                  </>
                )}
                {!deductionEnabled && !suggestedDeduction && (
                  <p className="subtle">
                    Tidak ada sisa tanggungan yang jatuh tempo untuk tanggal
                    ini. Potongan yang sudah tercatat tidak diterapkan dua kali.
                  </p>
                )}
              </section>
            )}
            {kind === "receipt" && deductionRules.length > 0 && (
              <div className="posting-preview">
                <span>
                  Potongan<strong>{rupiah(deductionToPost)}</strong>
                </span>
                <span>
                  Kas diterima<strong>{rupiah(netReceiptPreview)}</strong>
                </span>
              </div>
            )}
            {kind === "outlet" && (
              <details className="form-details">
                <summary>Harga setoran khusus per produk</summary>
                <p className="subtle">
                  Kosongkan untuk memakai harga default katalog. Rp0 berarti
                  harga nol yang disengaja.
                </p>
                <div className="form-grid">
                  {s.products.map((p) => (
                    <label className="form-field" key={p.id}>
                      <span>
                        {p.name} / {p.unit}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={prices[p.id] ?? ""}
                        placeholder={`Default ${rupiah(p.price)}`}
                        onChange={(e) => {
                          const next = { ...prices };
                          if (e.target.value === "") delete next[p.id];
                          else next[p.id] = Number(e.target.value);
                          setPrices(next);
                          setReview(false);
                        }}
                      />
                    </label>
                  ))}
                </div>
              </details>
            )}
            {kind === "templateMaterials" &&
              lineEditor(
                "Bahan yang belum terdaftar",
                lines,
                setLines,
                templateMaterialFields,
              )}
            {kind === "purchase" && materialsUnavailable && (
              <div className="alert alert-info">
                <span>
                  Belum ada bahan di master. Tutup formulir, lalu pilih{" "}
                  <strong>Pembelian dari template</strong> untuk mendaftarkan
                  bahan, atau <strong>Tambah bahan</strong> untuk mengisi
                  manual.
                </span>
              </div>
            )}
            {kind === "purchase" &&
              !materialsUnavailable &&
              lineEditor("Bahan dibeli", lines, setLines, purchaseFields)}
            {kind === "production" && (
              <>
                {lineEditor(
                  usesTargets
                    ? "Target stok siap per produk"
                    : "Produk yang selesai dibuat",
                  outputs,
                  setOutputs,
                  outputFields,
                )}
                {usesTargets && (
                  <ProductionTargetPreview state={s} rows={targetRows} />
                )}
                <p className="inline-note">
                  {usesTargets
                    ? "Catat retur layak terlebih dahulu. Produksi baru = target dikurangi retur dan stok siap lain yang masih layak. Angka produksi yang tersimpan adalah jumlah baru yang benar-benar perlu dibuat."
                    : "Draf lama mencatat jumlah produksi baru, tanpa pengurangan stok otomatis."}
                </p>
              </>
            )}
            {needsStock &&
              (stockUnavailable ? (
                <section
                  className="stock-setup-notice"
                  aria-labelledby="stock-setup-title"
                >
                  <h3 id="stock-setup-title">
                    {s.lots.some((l) => l.ready > 0)
                      ? "Tidak ada stok layak jual pada tanggal ini"
                      : "Belum ada stok produk siap kirim"}
                  </h3>
                  <p>
                    Katalog produk dan template perhitungan belum menambah stok.
                    Catat hasil produksi terlebih dahulu agar produk dapat
                    dipilih.
                  </p>
                  <Link href="/production" className="button button-primary">
                    Buka produksi <ArrowRight size={16} />
                  </Link>
                  <p className="subtle">
                    Jika barang sudah tersedia sebelum mulai memakai aplikasi,
                    pemilik dapat mencatatnya melalui Stok awal produk di menu
                    Produksi. Isi jumlah, nilai biaya, dan batas layak jual yang
                    sebenarnya.
                  </p>
                </section>
              ) : (
                <>
                  {lineEditor("Produk dikirim", lines, setLines, stockFields)}
                  <p className="inline-note">
                    Stok retur dan produksi baru digabung per produk. Retur yang
                    tersedia digunakan lebih dahulu; asal stok dicatat otomatis.
                  </p>
                </>
              ))}
            {kind === "directSale" && selectedOrder?.fulfillment === "sale" && (
              <>
                <section
                  className="posting-preview"
                  aria-label="Pembayaran pesanan"
                >
                  <span>
                    Uang masuk
                    <strong>
                      {rupiah(Number(values.amountReceived) || 0)}
                    </strong>
                  </span>
                  <span>
                    Akun penerima
                    <strong>
                      {s.accounts.find((a) => a.id === values.accountId)
                        ?.name ?? "Pilih akun"}
                    </strong>
                  </span>
                  <span>
                    Sisa piutang
                    <strong>
                      {rupiah(
                        Math.max(
                          0,
                          orderProgress(s, selectedOrder).lines.reduce(
                            (n, l) => n + l.remaining * l.price,
                            0,
                          ) - (Number(values.amountReceived) || 0),
                        ),
                      )}
                    </strong>
                  </span>
                </section>
                {Number(values.amountReceived) === 0 && (
                  <p className="inline-note">
                    Pembayaran Rp0: tidak ada uang masuk. Pesanan akan tercatat
                    sebagai piutang.
                  </p>
                )}
              </>
            )}
            {kind === "reconcile" && delivery && (
              <section className="reconciliation-items">
                <div className="section-title">
                  <h3>Hasil barang</h3>
                  <span className="subtle">
                    Dikirim {dateLabel(delivery.date)}
                  </span>
                </div>
                {delivery.lines
                  .filter((l) => remainingQty(l) > 0)
                  .map((l) => {
                    const lot = s.lots.find((x) => x.id === l.lotId),
                      p = s.products.find((p) => p.id === lot?.productId),
                      v = dispositions[l.id] ?? {},
                      left = remainingQty(l),
                      total =
                        Number(v.sold ?? 0) +
                        Number(v.returned ?? 0) +
                        Number(v.damaged ?? 0) +
                        Number(v.remaining ?? left);
                    return (
                      <fieldset className="reconciliation-item" key={l.id}>
                        <legend>
                          {p?.name} · {rupiah(l.price)} / {p?.unit}
                        </legend>
                        <p>
                          Dikirim {l.qty} · Sudah selesai {l.qty - left} ·{" "}
                          <strong>
                            Belum selesai {left} {p?.unit}
                          </strong>
                        </p>
                        <label className="checkbox-field complete-report">
                          <input
                            type="checkbox"
                            checked={Boolean(v.complete)}
                            onChange={(e) =>
                              updateDisposition(
                                l.id,
                                left,
                                "complete",
                                e.target.checked,
                              )
                            }
                          />
                          <span>
                            Laporan barang lengkap, tidak ada sisa di toko.
                            Hitung terjual dari kirim − retur − rusak.
                          </span>
                        </label>
                        <div className="disposition-grid">
                          {[
                            ["sold", "Terjual"],
                            ["returned", "Retur layak"],
                            ["damaged", "Rusak / hilang"],
                            ["remaining", "Sisa di lapak"],
                          ].map(([key, label]) => (
                            <label className="form-field" key={key}>
                              <span>{label}</span>
                              <input
                                type="number"
                                min="0"
                                max={left}
                                step="1"
                                inputMode="numeric"
                                readOnly={
                                  Boolean(v.complete) &&
                                  ["sold", "remaining"].includes(key)
                                }
                                value={Number(
                                  v[key] ?? (key === "remaining" ? left : 0),
                                )}
                                onChange={(e) => {
                                  updateDisposition(
                                    l.id,
                                    left,
                                    key,
                                    Number(e.target.value),
                                  );
                                }}
                              />
                            </label>
                          ))}
                        </div>
                        <p
                          className={
                            total === left ? "text-success" : "text-danger"
                          }
                        >
                          Jumlah {total} / {left} · Selisih {total - left}{" "}
                          {p?.unit}
                        </p>
                        {Number(v.returned ?? 0) > 0 && (
                          <p className="inline-note">
                            {number(Number(v.returned))} {p?.unit} retur
                            otomatis menjadi stok siap untuk{" "}
                            {dateLabel(
                              nextDayReturnDate(
                                String(values.salesDate || delivery.date),
                                String(values.date || today()),
                              ),
                            )}
                            . Barang yang tidak layak dicatat sebagai rusak.
                          </p>
                        )}
                      </fieldset>
                    );
                  })}
                <div className="posting-preview">
                  <span>
                    Penjualan terkonfirmasi
                    <strong>{rupiah(revenuePreview)}</strong>
                  </span>
                  <span>
                    Kas diterima
                    <strong>{rupiah(netReceiptPreview)}</strong>
                  </span>
                  <span>
                    {deductionEnabled && selectedDeduction
                      ? "Selisih setelah kas & potongan"
                      : "Selisih penjualan–setoran"}
                    <strong>
                      {rupiah(
                        revenuePreview -
                          netReceiptPreview -
                          (deductionEnabled && selectedDeduction
                            ? deductionAmount
                            : 0),
                      )}
                    </strong>
                  </span>
                </div>
                <p className="subtle">
                  Piutang akhir juga memperhitungkan tagihan lama dan setoran
                  awal yang dialokasikan secara FIFO. Selisih di atas bukan
                  penetapan kerugian.
                </p>
              </section>
            )}
            {kind === "debtPayment" && Boolean(values.debtId) && (
              <div className="inline-note">
                Sisa kewajiban:{" "}
                {rupiah(
                  (s.debts.find((d) => d.id === values.debtId)?.principal ??
                    0) +
                    (s.debts.find((d) => d.id === values.debtId)?.interest ??
                      0) +
                    (s.debts.find((d) => d.id === values.debtId)?.fees ?? 0),
                )}
                . Pembayaran aktual harus ditinjau pemilik.
              </div>
            )}
            {review && (
              <div className="review-panel">
                <h3>Cek data</h3>
                <dl>
                  {kind === "purchase" && (
                    <div>
                      <dt>Total pembelian</dt>
                      <dd>
                        {rupiah(
                          sum(
                            buildDailyPurchase(s, lines).lines.map(
                              (line) => Number(line.amount) || 0,
                            ),
                          ),
                        )}
                      </dd>
                    </div>
                  )}
                  {displayFields
                    .filter(
                      (f) =>
                        f.type !== "checkbox" &&
                        values[f.key] !== "" &&
                        values[f.key] !== undefined,
                    )
                    .map((f) => (
                      <div key={f.key}>
                        <dt>{f.label}</dt>
                        <dd>
                          {f.type === "select"
                            ? f.options?.find(
                                (o) => o.value === String(values[f.key]),
                              )?.label
                            : String(values[f.key])}
                        </dd>
                      </div>
                    ))}
                  {["receipt", "reconcile"].includes(kind) &&
                    deductionToPost > 0 && (
                      <>
                        <div>
                          <dt>Potongan tanggungan</dt>
                          <dd>{rupiah(deductionToPost)}</dd>
                        </div>
                        <div>
                          <dt>Kas benar-benar diterima</dt>
                          <dd>{rupiah(netReceiptPreview)}</dd>
                        </div>
                      </>
                    )}
                </dl>
              </div>
            )}
            {!review && (
              <details className="form-help">
                <summary>Petunjuk</summary>
                <p>{config.hint}</p>
              </details>
            )}
          </div>
          <div className="dialog-footer">
            <Button
              variant="secondary"
              type="button"
              disabled={busy}
              onClick={review ? () => setReview(false) : onClose}
            >
              {review ? "Ubah" : "Batal"}
            </Button>
            {canDraft &&
              !review &&
              !stockUnavailable &&
              !materialsUnavailable && (
                <Button
                  variant="secondary"
                  type="button"
                  disabled={busy}
                  onClick={saveDraft}
                >
                  Simpan draf
                </Button>
              )}
            <Button
              type="submit"
              disabled={busy || stockUnavailable || materialsUnavailable}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={16} />
                  Menyimpan…
                </>
              ) : review ? (
                "Simpan"
              ) : (
                <>
                  Cek ulang
                  <ArrowRight size={16} />
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
