import type { RecurringRule } from "@/lib/domain/types";

// January 2027 starts on Friday: the first Monday/Tuesday provide the
// fortnightly phase requested by the owner, without assuming prior payments.
export const ownerSchedules: Record<string, Partial<RecurringRule>> = {
  amarta: { weekday: 3, note: "Setiap Rabu." },
  "mbak-jum": { weekday: 0, note: "Setiap Minggu." },
  faza: {
    frequency: "interval",
    intervalDays: 5,
    anchorDate: "2027-01-12",
    note: "Cadangkan Rp250.000 setiap 5 hari mulai 12 Januari 2027, sesuai rencana awal pemilik; dapat disesuaikan jika kebutuhan kiriman berubah.",
  },
  btpn: {
    weekday: 1,
    anchorDate: "2027-01-04",
    note: "Senin setiap 14 hari, mulai Senin pertama Januari 2027 (4 Januari).",
  },
  mekar: {
    weekday: 2,
    anchorDate: "2027-01-05",
    note: "Selasa setiap 14 hari, mulai Selasa pertama Januari 2027 (5 Januari).",
  },
  jatim: { monthEnd: true, note: "Hari terakhir setiap bulan kalender." },
  "bri-ayah": { monthDay: 26, note: "Setiap tanggal 26." },
  "bri-kur": { monthDay: 20, note: "Setiap tanggal 20." },
  "bina-arta": { monthDay: 10, note: "Setiap tanggal 10." },
  "hutang-pkk": {
    name: "HUTANG PKK KETOK",
    monthDay: 5,
    note: "Setiap tanggal 5.",
  },
};
