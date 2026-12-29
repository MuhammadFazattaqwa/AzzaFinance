# DESIGN.md — Azza Finance

> **Versi:** 1.0 | **Tanggal:** 29 Desember 2026  
> **Aplikasi:** Azza Finance — operasional dan keuangan Azza Snack  
> **Sumber referensi visual:** `marketing-dashboard.html` (HTML yang diberikan pengguna)  
> **Dokumen kebutuhan:** `PRD.md`  
> **Penerapan:** Next.js + React + TypeScript + Tailwind CSS; responsif desktop/mobile.

Dokumen ini adalah spesifikasi desain untuk developer, designer dan coding agent. Terapkan konsisten pada semua halaman. Tidak perlu menyalin markup, merek, data marketing, atau komposisi halaman referensi secara mentah; bangun antarmuka baru untuk proses kerja Azza Snack. PRD mengatur aturan bisnis, sementara dokumen ini mengatur hierarki visual dan interaksi.

## 1. Design direction

**Karakter:** modern financial operations dashboard, tenang, jelas, padat informasi tetapi tidak sesak, terlihat seperti produk yang matang. Aksen lime pada kanvas terang dan sidebar charcoal gelap menjadi identitas visual. Lebih mengutamakan kemudahan pencatatan harian daripada tampilan dekoratif.

### 1.1 Pengamatan terhadap referensi

Karakter berikut diambil dari pembacaan CSS dan struktur HTML, bukan screenshot atau hasil uji visual runtime.

| Aspek | Referensi marketing dashboard | Adaptasi Azza Finance |
|---|---|---|
| Font | Inter | Inter, angka tabular; Bahasa Indonesia. |
| Struktur | Sidebar tetap 224px, area konten terang | Sidebar 232px, grup menu produksi/keuangan; konten fokus pada alur operasional. |
| Warna | Brand lime #8ee900, sidebar #111318, CTA biru #2878f7 | Palet lime-charcoal yang diredam, CTA biru finance yang lebih kontras; identitas Azza. |
| Surface | App putih, kartu #f6f6f7, border tipis | Kanvas putih/off-white dan satu level surface abu hangat; hindari nested card. |
| Bentuk | Radius kartu 16px; kontrol 9–12px | Kartu 14–16px, kontrol 10px; compact, sedikit shadow. |
| KPI | Grid empat kolom, ikon kecil, angka besar | KPI laba, kas, tabungan, dan utang. Subtotal bukan KPI dekoratif. |
| Grafik | Chart bar, line, legend, date filter; warna lime dan biru | Grafik omzet/laba, kas masuk/keluar, utang; skala dan label jelas. |
| Tabel | Toolbar search/filter, status dot/badge, pagination, row actions | Tabel lapak, distribusi, retur, setoran, transaksi dan utang yang dapat ditindaklanjuti. |
| Responsif | Sidebar menyusut dan berubah horizontal | Tablet icon rail; mobile header + bottom nav untuk tugas utama, menu tambahan melalui drawer. |
| Modal | Dialog kompak, field jelas, toast | Dialog ringan untuk konfirmasi; drawer/page penuh untuk rekonsiliasi multi-item. |

### 1.2 Prinsip desain

1. **Data first.** Hierarki: angka utama → makna → status → detail → aksi.
2. **Simple and actionable.** Setiap elemen harus membantu keputusan atau input. Tidak ada hero, dekorasi promosi, statistik palsu, badge sekadar hiasan, ataupun slogan berulang.
3. **Praktis di HP.** Operator harus bisa menyelesaikan produksi, setoran, retur dan pencatatan kas dengan sedikit tap.
4. **Honest finance.** Kas bukan laba, setoran bukan seluruh omzet, saldo tabungan bukan tambahan di luar total kas. Label estimasi dan konflik wajib tampak.
5. **Consistency.** Komponen, spacing, pola filter, format nominal, status dan tombol seragam.
6. **Accessible.** Kontras, fokus keyboard, label aksi dan pesan kesalahan bukan sekadar warna.
7. **No AI-slop.** Hindari gradient besar, glow, glassmorphism, radius berlebihan, giant headings, emoji acak, ilustrasi stok dan bento grid berlebihan.
8. **Progressive disclosure.** Ringkasan cepat di dashboard; detail lengkap setelah klik/drill-down. Tidak menyembunyikan kekurangan kas yang perlu ditangani.

## 2. Brand, warna, token

Identitas awal: wordmark **Azza Finance** dengan simbol geometris "A" sederhana menggunakan kotak lime beradius 9px. Subtitle "Azza Snack" hanya pada login/sidebar jika membantu membedakan usaha. Ini placeholder desain sampai logo usaha diberikan. Hindari mengarang logo resmi atau menyatakan merek final.

### 2.1 Token warna inti (usulan)

| Token | Hex | Penggunaan |
|---|---|---|
| brand | #A3E635 | Brandmark, indikator terpilih terbatas, chart utama pada surface gelap/terang |
| brand-ink | #17230B | Teks di atas lime |
| brand-deep | #417009 | Aksen hijau dengan kontras pada latar terang |
| sidebar | #141A18 | Sidebar charcoal bernuansa hijau, berbeda dari template marketing |
| sidebar-hover | #242D29 | Hover di sidebar |
| sidebar-border | #303A35 | Separator sidebar |
| sidebar-text | #F4F7F4 | Menu utama |
| sidebar-muted | #A6B2AB | Label grup dan metadata |
| app-bg | #FFFFFF | Kanvas utama |
| surface | #FFFFFF | Tabel, dialog, field bersih |
| surface-muted | #F5F6F5 | KPI, hover, bagian sekunder |
| surface-subtle | #FAFAF9 | Table header, region tenang |
| border | #E1E5E2 | Garis pemisah dan kartu |
| border-strong | #C8D0CA | Batas kontrol yang perlu terlihat |
| text | #141815 | Heading, nilai utama |
| text-body | #333C35 | Isi |
| text-muted | #626B65 | Label, caption dan hint |
| text-disabled | #939A95 | Kontrol nonaktif saja |
| action | #1D63D3 | Primary button, link |
| action-hover | #164FAE | Hover CTA |
| action-ink | #FFFFFF | Teks pada CTA biru |
| focus | #1D63D3 | Focus ring |
| success | #166534 | Lunas, laba positif, siap |
| success-bg | #DCFCE7 | Latar badge success |
| warning | #8A4B08 | Tempo dekat, belum lengkap |
| warning-bg | #FEF3C7 | Latar warning |
| danger | #B42318 | Defisit, overdue, rusak, error |
| danger-bg | #FEE4E2 | Latar danger |
| info | #1E40AF | Info/provisional |
| info-bg | #DBEAFE | Latar info |
| neutral | #475569 | Status biasa/draft |
| neutral-bg | #E9EDF0 | Latar badge neutral |
| chart-primary | #A3E635 | Bar omzet/seri utama |
| chart-primary-line | #4F780C | Line/label kontras hijau |
| chart-secondary | #3B82F6 | Seri pembanding |
| chart-tertiary | #8B5CF6 | Seri tambahan bila memang perlu |
| chart-outflow | #64748B | Pengeluaran pada chart |
| chart-negative | #B42318 | Nilai negatif |
| chart-grid | #E3E7E4 | Garis bantu chart |

Aksen lime tidak boleh menjadi teks kecil di atas putih atau dipakai memenuhi seluruh layar. Gunakan warna semantik gelap untuk label/status. Target kontras WCAG AA untuk teks; uji implementasi final di setiap state. Tidak perlu dark mode global pada MVP: sidebar gelap bukan dark mode.

### 2.2 CSS custom properties

Implementasikan satu sumber token; jangan menulis variasi hex acak di setiap file.

```css
:root {
  --brand: #a3e635;
  --brand-ink: #17230b;
  --brand-deep: #417009;
  --sidebar: #141a18;
  --sidebar-hover: #242d29;
  --sidebar-border: #303a35;
  --sidebar-text: #f4f7f4;
  --sidebar-muted: #a6b2ab;
  --background: #ffffff;
  --surface: #ffffff;
  --surface-muted: #f5f6f5;
  --surface-subtle: #fafaf9;
  --border: #e1e5e2;
  --border-strong: #c8d0ca;
  --foreground: #141815;
  --text-body: #333c35;
  --muted-foreground: #626b65;
  --disabled: #939a95;
  --primary: #1d63d3;
  --primary-hover: #164fae;
  --primary-foreground: #ffffff;
  --ring: #1d63d3;
  --success: #166534;
  --success-bg: #dcfce7;
  --warning: #8a4b08;
  --warning-bg: #fef3c7;
  --destructive: #b42318;
  --danger-bg: #fee4e2;
  --info: #1e40af;
  --info-bg: #dbeafe;
  --neutral: #475569;
  --neutral-bg: #e9edf0;
  --chart-1: #a3e635;
  --chart-1-line: #4f780c;
  --chart-2: #3b82f6;
  --chart-3: #8b5cf6;
  --chart-outflow: #64748b;
  --chart-negative: #b42318;
  --chart-grid: #e3e7e4;
  --radius-control: 10px;
  --radius-card: 16px;
  --radius-dialog: 18px;
  --sidebar-width: 232px;
  --rail-width: 76px;
  --shadow-control: 0 1px 2px rgb(20 24 21 / 5%);
  --shadow-popover: 0 12px 36px rgb(20 24 21 / 12%);
}
```

Map tokens ke Tailwind/theme komponen sesuai versi paket yang dipilih, bukan default shadcn yang tidak disesuaikan.

## 3. Typography, spacing, sizing

Gunakan Inter (disajikan secara lokal bila memungkinkan), fallback system sans-serif. Jangan mengambil font dari jalur file prototipe yang tidak tersedia. Hindari serif untuk dashboard.

| Elemen | Desktop | Mobile | Weight / line-height |
|---|---:|---:|---|
| Page title | 26px | 22px | 650 / 1.2 |
| Section heading | 17px | 16px | 600 / 1.4 |
| KPI amount | 26–30px | 21–24px | 650 / 1.15 |
| Body / form | 14px | 14–16px | 400–500 / 1.5 |
| Nav / button | 14px | 14px | 550–600 / 1.4 |
| Table body | 13–14px | 14px | 400–500 / 1.45 |
| Table header / caption | 12–13px | 12–13px | 550 / 1.4 |
| Helper | 12px | 12–13px | 400 / 1.5 |

- Angka nominal/qty pakai `font-variant-numeric: tabular-nums`. Nilai tabel rata kanan; tanggal dan teks rata kiri.
- Gunakan skala 4px: 4, 8, 12, 16, 20, 24, 32, 40, 48.
- Page padding desktop 24px (32px layar besar), tablet 20px, mobile 16px.
- Grid gap utama 16px; kartu padding 16–20px; row gap 8–12px.
- Kontrol desktop min. 40px, mobile min. 44px. Target tap ikon mobile 44px.
- Table row desktop min. 52px, header 44px. Jangan memotong nominal, satuan, atau status penting.
- Card radius 16px; small card 12px; button/input 10px; badge 6–8px, tidak perlu pill untuk semua komponen.
- Border 1px. Shadow tipis hanya pada kontrol atau popover/dialog; tanpa shadow berat pada seluruh kartu.

## 4. Layout global dan navigasi

### 4.1 Desktop

```text
┌─────────────────────┬──────────────────────────────────────────────────────────┐
│ A Azza Finance      │ Dashboard                              [Periode] [Catat] │
│ Azza Snack          │ Ringkasan transaksi dan rekonsiliasi                      │
│                     ├──────────────────────────────────────────────────────────┤
│ Ringkasan           │ [Kas aktual] [Laba hari ini] [Tabungan] [Sisa utang]       │
│  Dashboard          ├──────────────────────────────────┬───────────────────────┤
│                     │ Tren omzet & laba                │ Perlu ditindaklanjuti │
│ Operasional         │ grafik                            │  - Retur/setoran ...  │
│  Produksi           │                                  │  - Utang ...         │
│  Distribusi         ├──────────────────────────────────┴───────────────────────┤
│  Setoran & retur    │ Status lapak                 [Cari] [Filter] [Lihat semua]│
│  Lapak & toko       │ Lapak  Kirim  Terjual  Retur  Setoran  Piutang  Status   │
│  Produk & bahan     │ ...                                                      │
│                     ├──────────────────────────────────┬───────────────────────┤
│ Keuangan            │ Transaksi terbaru                │ Rencana dana         │
│  Transaksi          │ ...                              │ ...                  │
│  Tabungan           │                                  │                      │
│  Utang              │                                  │                      │
│  Rencana dana       │                                  │                      │
│  Laporan            │                                  │                      │
│ Pengaturan         │                                  │                      │
│ Profil              │                                  │                      │
└─────────────────────┴──────────────────────────────────────────────────────────┘
```

- Sidebar fixed/sticky 232px; scroll internal bila tinggi layar kurang; konten tidak terhalang.
- Active nav berupa surface terang dengan teks gelap dan ikon yang jelas, bukan gradien. Gunakan `aria-current="page"`.
- Sidebar brand di atas; kelompok Ringkasan, Operasional, Keuangan dan Pengaturan. Hindari label yang terlalu panjang. Produk & bahan bisa berupa expandable group, sementara Penjualan langsung tersedia dari Distribusi/Penjualan subnav atau quick action.
- Desktop topbar dalam alur halaman, tidak harus sticky. Judul, caption hanya bila menambah informasi, filter periode dan satu primary CTA. Breadcrumb hanya untuk halaman detail.
- Konten max-width sekitar 1600px dan center jika monitor sangat lebar.
- Dashboard 12 kolom: empat KPI dalam satu baris; grafik 8 kolom, daftar tugas 4 kolom; tabel lapak full-width; aktivitas dan rencana dana dalam dua panel. Jika data utama butuh lebih besar, gunakan layout linear. Bukan kumpulan kartu dekoratif.

### 4.2 Responsive

| Lebar viewport | Perilaku |
|---|---|
| ≥1280px | Sidebar 232px, 4 KPI, chart + task side-by-side, tabel lengkap. |
| 1024–1279px | Sidebar penuh atau rail sesuai ruang; 2–4 KPI, chart dan task dapat stack bila sempit. |
| 768–1023px | Icon rail 76px dengan tooltip/focus label dan tombol expand; 2 KPI per row; chart/table lebih lebar. |
| 360–767px | Header compact + bottom nav; 2 KPI jika nilai muat, jika tidak satu kolom; semua form stack; tabel critical berubah menjadi daftar kartu atau scroll lokal terlabel. |

Mobile bottom nav (maks. 5): Dashboard, Operasional, Setoran, Keuangan, Lainnya. "Operasional" membuka ringkasan produksi/distribusi; "Keuangan" membuka transaksi, tabungan, utang dan rencana melalui subnav; "Lainnya" drawer berisi katalog/lapak/laporan/pengaturan. Label selalu terlihat; tanpa hamburger-only untuk pekerjaan harian. Setoran selalu mudah ditemukan.

```text
┌──────────────────────────┐
│ A  Azza Finance      [☰] │
│ Dashboard     [Periode]  │
│ [Catat transaksi]        │
│ [Kas aktual] [Laba]       │
│ [Tabungan]   [Utang]      │
│ Rekonsiliasi perlu input  │
│ [Lapak A] [Lanjutkan]     │
│ [Lapak B] [Lanjutkan]     │
│ Tren kas/laba             │
│ Transaksi terbaru         │
├──────────────────────────┤
│ Home Operasi Setor Kas ...│
└──────────────────────────┘
```

Tambahkan padding bawah untuk safe-area dan tinggi bottom navigation; jangan menutupi CTA submit. Mobile form panjang gunakan route/sheet full-height dengan sticky footer yang memberi ruang aman. Tidak ada scroll-x halaman; tabel boleh scroll lokal dengan sticky kolom nama bila perlu.

## 5. Komponen inti

| Komponen | Spesifikasi |
|---|---|
| AppShell | Sidebar/rail, mobile header/nav, halaman konten; responsif, keyboard/focus. |
| PageHeader | Judul, periode opsional, aksi utama, aksi sekunder seperlunya. |
| MetricCard | Label 12–13px, amount tabular, ikon kecil 32px opsional, satu info penting; klik untuk drill-down bila memang bisa. |
| MoneyText | IDR format konsisten; saldo negatif eksplisit minus; tanpa mengandalkan warna. |
| StatusBadge | Label status + dot/icon bila berguna; warna semantik. |
| DataTable | Search debounce, filter, sort, pagination berbasis server; header jelas dan nominal rata kanan; row action menu. |
| DateRangeFilter | Hari ini, Kemarin, 7 hari, Bulan ini, Custom; tampilkan rentang aktual. |
| FormField | Label, unit/satuan, helper, error; input angka terkontrol; jangan pakai placeholder sebagai label. |
| CurrencyInput | Prefix Rp, format display lokal, raw integer saat submit; validasi jumlah/decimal sesuai tipe. |
| QuantityInput | Unit pcs/paket/gram/dll sesuai master, min & max, error stok/distribusi. |
| LineItemEditor | Tambah item, pilih SKU/lot, qty, price snapshot, subtotal; mobile tiap item stack; baris dapat dihapus jika draft. |
| ReconciliationEditor | Kiriman awal, qty belum selesai, terjual, retur layak/rusak, sisa, indikator selisih; preview penjualan/piutang dan konfirmasi. |
| CashTransactionForm | Jenis transaksi, kategori, alasan, akun, tanggal, nominal, bukti opsional, link sumber; transfer mode terpisah. |
| BalanceBreakdown | Total kas + pecahan per akun/pos; beritahu tabungan merupakan bagian total; dana bebas vs terlindungi. |
| DebtPriorityRow | Kreditur, kewajiban, due date, minimum, skor/tier, alasan, saran bayar, data kurang, status review. |
| AuditTimeline | Peristiwa berurutan (tanggal, pengguna, sumber, alasan) dengan link referensi. |
| ConfirmDialog | Ringkasan dampak, tombol batal dan konfirmasi spesifik; destructive hanya untuk tindakan koreksi yang sah. |
| EmptyState | Satu kalimat penyebab, satu CTA yang relevan. Tidak mengisi dashboard dengan placeholder angka palsu. |
| LoadingSkeleton | Ukuran sama dengan data final; hindari layout shift. |
| InlineAlert | Defisit, stok minus, pending, periode lock; jelaskan tindakan berikutnya. |
| Toast | Feedback singkat setelah server sukses/gagal; angka penting tetap di layar, bukan hanya toast. |

### 5.1 Buttons

- Primary: biru solid, teks putih; hanya satu aksi paling penting per area.
- Secondary: putih, border, teks gelap; untuk export, filter, batal.
- Tertiary: ghost/inline untuk "Lihat rincian", "Riwayat"; ikon tanpa label hanya untuk tindakan standar dengan tooltip/accessible label.
- Destructive: merah semantik untuk reversal/koreksi yang sah, selalu konfirmasi dan alasan bila dibutuhkan. Jangan tampilkan ikon hapus untuk transaksi posted.
- Saat submit: nonaktif sementara, label "Menyimpan…" dan indikator loading; mencegah klik ganda. Setelah gagal jangan hilangkan data draft. Jangan mengumumkan sukses sebelum server mengembalikan hasil.

### 5.2 Table & status

- Toolbar: judul/jumlah hasil, pencarian, filter periode/status, CTA. Jangan mengulang judul halaman di header tabel.
- Tabel zebra tidak wajib; gunakan garis pembatas horizontal halus dan hover yang menunjukkan row dapat diklik.
- Maksimal satu menu aksi per baris bila >2 aksi. Aksi posted: "Lihat detail", "Koreksi" (jika izin); draft: "Edit", "Hapus draft" (konfirmasi).
- Pagination 20 default, pilihan 20/50/100 bila perlu; tampilkan "1–20 dari 72".
- Empty terfilter berbeda dengan empty awal: "Tidak ada hasil untuk filter ini" + reset filter.

| Status | Teks |
|---|---|
| Neutral | Draf, Terjadwal, Belum mulai |
| Info | Provisional, Pengiriman terbuka, Belum direkonsiliasi |
| Warning | Sebagian, Mendekati tempo, Data belum lengkap, Perlu ditinjau |
| Success | Lunas, Terverifikasi, Rekonsiliasi selesai |
| Danger | Lewat tempo, Defisit, Rusak/hilang, Konflik validasi |

Jangan gunakan badge hijau hanya karena angka positif jika masih provisional. Data yang tidak ada tampil "—" dengan konteks; Rp0 berarti angka nol yang diketahui. Status laporan dan status pembayaran berbeda.

## 6. Page specifications

### 6.1 Login & setup awal — `/login`, `/settings`

Login sederhana: satu panel, wordmark, email/password, masuk dan pemulihan akses. Tidak ada foto generik atau marketing hero. Setup Owner: informasi usaha → akun kas/tabungan → saldo/stok/piutang/utang awal → katalog dan lapak → tinjau. Bisa simpan draft. Tampilkan warning bahwa saldo awal bukan pemasukan harian. Mode demonstrasi terpisah dan diberi label jelas.

### 6.2 Dashboard — `/`

**Tujuan:** memahami kondisi usaha dalam beberapa detik dan langsung melanjutkan pekerjaan yang belum selesai.

- Header "Dashboard" + filter periode dan aksi "Catat transaksi" (dropdown operasional jika sesuai).
- KPI inti: **Kas aktual (saat ini)**, **Laba hari ini/periode** (label provisional bila belum lengkap), **Tabungan (bagian kas, saat ini)**, **Sisa utang (saat ini)**. Metrik saldo menggunakan waktu snapshot eksplisit dan tidak berubah menyesatkan saat filter periode dipilih; grafik/arus periode mengikuti filter.
- Breakdown ringkas uang masuk, uang keluar, penjualan aktual, piutang lapak dan kas bebas pada panel atau header chart; jangan tambah banyak kartu sejajar.
- Prioritaskan panel "Perlu ditindaklanjuti": retur pagi hari, setoran belum lengkap, low stock, utang jatuh tempo, kekurangan dana (jika ada); tampilkan data asli dan link tindakan.
- Grafik utama "Omzet & laba" dengan date range; tab "Arus kas" menampilkan uang masuk/keluar pada tanggal kas. Tampilkan label/legend, sumbu Rp, tooltip nominal lengkap dan status estimasi.
- Tabel lapak: nama, produk dikirim, terjual terverifikasi, retur, sisa, uang setor, piutang dan status. Beberapa satuan produk berbeda tidak dijumlah buta: gunakan rincian SKU atau jumlah unit dengan unit konsisten.
- Bagian bawah: transaksi terbaru dan rencana dana terdekat, masing-masing maksimal 5 baris + link laporan.
- Pada mobile, panel tugas berada sebelum grafik jika ada rekonsiliasi/defisit kritis.

**Contoh KPI** (hanya mockup, angka tidak boleh dijadikan saldo usaha nyata):

```text
Kas aktual        Laba produksi      Tabungan           Sisa utang
Rp5.750.000       Rp440.500          Rp2.500.000        Rp28.500.000
Saat ini           Simulasi           Bagian dari kas   Saat ini • simulasi
```

### 6.3 Katalog produk — `/products`

Tabel SKU/nama, unit jual, harga default, biaya unit terakhir (aktual/estimasi), status, aksi. Header "Tambah produk". Detail/Edit: nama, satuan, harga, SKU opsional, status, opsi catatan. Harga setoran khusus per lapak berada di detail lapak. Produk historis tidak terhapus. Margin hanya tampil jika biaya unit valid.

### 6.4 Bahan baku — `/materials`

Tab "Stok", "Pembelian", "Pemakaian". Ringkasan nilai stok dan bahan menipis (bila threshold diatur). Tabel bahan: qty on hand, unit, biaya rata-rata, nilai stok, status. Form pembelian beberapa item, biaya, tanggal, metode pembayaran dan akun/utang. Form pemakaian rata-rata per periode atau aktual, jelaskan bahwa uang keluar pembelian berbeda dari biaya pemakaian. Pada estimasi, beri label di baris dan laporan. Form koreksi stok beralasan; jangan edit saldo secara langsung.

### 6.5 Produksi — `/production`

- Daftar batch: tanggal, produk/lot, output qty sesuai satuan, biaya total, status estimasi, status batch.
- CTA "Tambah produksi".
- Form stepper ringan jika perlu: Info batch → Pemakaian bahan & biaya → Hasil produk dan alokasi biaya → Konfirmasi.
- Form batch dapat mengandung beberapa produk dan satuan. Item material menampilkan stok tersisa, unit cost snapshot, total pemakaian. Biaya per SKU dan total alokasi harus sesuai biaya batch.
- Preview biaya bahan, biaya langsung tambahan, total biaya batch, hasil, biaya per unit per SKU, potensi omzet. Jika belum lengkap, draft/estimated dengan warning jelas.
- Button "Simpan draf" dan "Posting produksi", dengan konfirmasi stok dan biaya. Setelah posted arahkan ke detail atau buat pengiriman, bukan form kosong.

### 6.6 Lapak — `/outlets`, `/outlets/[id]`

Tabel nama/kontak, status aktif, model penjualan, pengiriman terbuka, penjualan periode, piutang, setoran terakhir. Detail dengan header nama, kontak, status, nilai piutang dan aksi "Buat pengiriman" / "Catat setoran". Tab riwayat pengiriman, penjualan/retur, setoran/piutang, harga khusus. Form harga penyetoran per produk dan unit. Performa lapak gunakan sell-through (terjual terverifikasi / qty yang sudah memiliki hasil final; jelaskan denominator); jangan bandingkan paket vs pcs seolah sama. Tampilkan status belum lengkap.

### 6.7 Distribusi — `/distribution`

- Tabel: nomor pengiriman, tanggal, lapak, item/lot, status, sisa belum selesai, nilai potensi; label potensi bukan pendapatan.
- CTA "Buat pengiriman".
- Form pilih tanggal/lapak, tambah SKU dan lot, qty, harga snapshot, catatan. Tampilkan available stock dan validasi.
- Footer preview jumlah per SKU, total potensi omzet, status. Konfirmasi memindahkan barang, tidak menambah kas.
- Detail: timeline produksi/kirim/rekonsiliasi, bagian item pending, retur, penjualan, link setoran. Aksi "Rekonsiliasi" untuk pengiriman terbuka.

### 6.8 Setoran & retur — `/settlements` (layar kritis)

Header "Setoran & retur", default menampilkan distribusi yang belum selesai sampai hari kemarin. Quick filters: "Perlu direkonsiliasi", "Belum lunas", "Selesai", rentang tanggal. Cari lapak. Daftar masuk berdasarkan pengiriman, bukan hanya total uang.

```text
Setoran & retur
[Perlu direkonsiliasi] [Belum lunas] [Selesai]             [Cari lapak]
Lapak A · Kirim Sen, 28 Des                           Belum selesai
100 pcs Tahu Bakso | Qty belum direkonsiliasi: 100
[Rekonsiliasi]

REKONSILIASI LAPAK A
Pengiriman Sen, 28 Des | Catat Sel, 29 Des
Tanggal penjualan [28 Des 2026]  Tanggal pencatatan [29 Des 2026]
Tahu Bakso · harga setoran Rp2.200/pcs
Dikirim 100 | Sudah selesai 0 | Belum selesai 100
Terjual [85]  Retur layak [12]  Rusak [3]  Sisa di lapak [0]
Total 100 / 100 ✓   | Penjualan Rp187.000

Setoran diterima [Rp150.000] [Akun kas] [Tanggal terima]
Piutang dari transaksi ini Rp37.000
[Catatan] [Bukti opsional]
[Simpan draf]                                  [Tinjau & simpan]
```

- Tampilan desktop dua kolom: data barang dan ringkasan dampak (nilai penjualan, kas, piutang, jumlah retur); mobile stack dengan sticky footer.
- Tanggal kirim tampil read-only; tanggal penjualan dan penerimaan dapat berbeda. Validasi periode locked.
- Untuk rekonsiliasi parsial, tampilkan qty yang sebelumnya sudah diposting agar pengguna tidak menginput ulang. Kolom sisa di lapak adalah qty outstanding setelah posting ini, bukan retur.
- Error real-time: jumlah tidak seimbang, qty melebihi sisa, tanggal tidak valid, stok/kondisi belum dinyatakan. Tampilkan selisih secara numerik, jangan hanya merah.
- Jika retur belum dinilai layak, tandai karantina/menunggu verifikasi; jangan langsung jual ulang.
- Setoran dapat dicatat tanpa rekonsiliasi lengkap lewat mode "Catat setoran saja"; menunjukkan saldo belum dialokasikan serta daftar tagihan untuk alokasi.
- Setelah konfirmasi server, tampilkan receipt ID, dampak kas/penjualan dan aksi lanjut ke lapak berikutnya. Jangan buat entri uang masuk tambahan dari toast atau form lain.

### 6.9 Penjualan langsung — `/sales`

Form sederhana produk, qty, lot, harga, tanggal, metode pembayaran, tunai/piutang. Tabel riwayat penjualan. Tidak memerlukan tampilan POS layar penuh. Jika usaha tidak menjalankan penjualan langsung, menu boleh disembunyikan berdasarkan konfigurasi.

### 6.10 Transaksi — `/finance/transactions`

Header dengan aksi "Catat transaksi" dan filter periode/akun/kategori. Ringkasan masuk, keluar, saldo bersih kas periode, saldo saat ini jelas berbeda.

Tabel: tanggal, deskripsi, kategori, sumber, akun, masuk, keluar, status. Transfer memakai label **Transfer internal** dan dua sisi detail; jangan tampil sebagai pendapatan/beban. Setoran dan pembayaran otomatis tampil read-only melalui link sumber; pengguna tidak mencatat keduanya lagi. Form jenis: Uang masuk / Uang keluar / Transfer internal. Tampilkan nominal dan saldo setelah transaksi; validasi saldo. Tombol posting berlabel "Simpan transaksi".

### 6.11 Tabungan — `/finance/savings`

- Total tabungan, bagian total kas, dana terlindungi dan dana bebas.
- Daftar akun tabungan riil dan pos virtual terpisah dengan penjelasan hubungan, target opsional, progress, saldo, tujuan.
- Aksi "Transfer tabungan" (riil) dan "Alokasikan pos" (virtual); preview kas asal/tujuan dan saldo bebas. Tidak menambah total kas.
- Riwayat alokasi, transfer, pelepasan, dan penarikan. Target yang belum ditetapkan tidak punya progress bar buatan.
- Jika sumber dana sama atau kurang, beri error; tabungan terkunci membutuhkan persetujuan Owner.

### 6.12 Utang — `/finance/debts`, `/finance/debts/[id]`

Ringkasan sisa pokok, biaya terutang, total kewajiban, jatuh tempo dalam horizon. Tabel kreditur, status, sisa utang, kewajiban minimum, jatuh tempo, risk/tier, prioritas. Aksi utama "Tambah utang", aksi sekunder "Lihat prioritas".

Detail: kontrak/kesepakatan, saldo per komponen, jadwal cicilan, histori pembayaran, alasan risiko, bukti. Form pembayaran menampilkan pokok, bunga, denda, total, akun, alokasi pada kewajiban, sisa baru. Jika bunga belum diketahui, tampil "Belum diisi"; jangan anggap 0. Jangan menyamakan utang awal dan sisa kewajiban.

### 6.13 Prioritas utang — `/finance/debts/priority`

```text
Prioritas pembayaran                       [Horizon: 7 hari] [Hitung ulang]
Kas untuk utang        Minimum jatuh tempo        Kekurangan
Rp700.000              Rp900.000                 Rp200.000
[!] Dana untuk minimum belum cukup. Tinjau kewajiban sebelum membayar.

Kewajiban             Tempo        Min. bayar    Skor/Tier       Saran
Supplier              ...          Rp500.000    Kritis • wajib  ...
Pinjaman              ...          Rp400.000    Tinggi • wajib  ...
Alasan: risiko pasokan / sudah jatuh tempo / denda terverifikasi
[Lihat kriteria] [Sesuaikan rencana]
```

- Filter horizon, peraturan skor dan tautan ke data sumber. Jelaskan "skor prioritas" bukan jaminan, tier wajib lebih penting daripada skor.
- Setiap baris memperlihatkan minimum, skor, alasan utama, nominal saran (simulasi), saldo tersisa, indikator data kurang dan defisit jika ada. Jangan hanya memberi angka skor.
- Jika data kurang atau dana tidak cukup, banner warning/danger dan mode review; tidak ada pembayaran otomatis.
- Panel "Detail penilaian" memberi bobot/skala, sumber, override dan alasan. Pengeditan aturan hanya Owner.
- Aksi "Catat pembayaran" membuka form pembayaran yang diisi awal tetapi masih harus dikonfirmasi. Rekomendasi bukan posting.

### 6.14 Rencana dana & pengeluaran — `/finance/plans`

- Toggle tampilan "Daftar" (MVP default) dan kalender sederhana hanya bila bermanfaat.
- Ringkasan kas aktual → dana terlindungi → kebutuhan operasional belum didanai → dana untuk utang. Detail akun/pos dan asumsi.
- Daftar rencana berdasarkan tanggal: belanja bahan, operasional, utang terjadwal (referensi, bukan duplikat), tabungan dan kebutuhan lainnya; status planned/reserved/realized.
- Form tambah rencana, tanggal, nominal, kategori, prioritas wajib, akun/pos pendanaan, link kewajiban.
- Simulasi alokasi: preview perubahan nilai tanpa posting. Jika defisit, daftar kebutuhan yang belum tertutup dan penyebab; tombol simpan rencana bukan "Bayar".
- Proyeksi 7/30/90 hari (P1) tampilkan expected cash terpisah dari real cash dan skenario konservatif/normal/optimistis dengan asumsi, bukan klaim kepastian.

### 6.15 Laporan — `/reports`

Tab/selector: Laba & rugi, Arus kas, Produksi, Penjualan per lapak/produk, Retur, Piutang, Utang, Tabungan. Header filter tanggal, SKU/lapak/akun jika relevan, tombol "Ekspor CSV". Tampilkan basis tanggal (penjualan vs cash), status kelengkapan, ringkasan, grafik bila menambah makna, tabel detail. Klik nominal untuk melihat transaksi sumber. Format CSV menyimpan angka numerik dan tanggal jelas; UI memakai locale id-ID.

### 6.16 Pengaturan — `/settings`

Kelompok usaha, akun/saldo awal, satuan/katalog (link), aturan prioritas, buffer/horizon/cadangan, akses anggota, penguncian periode, audit dan ekspor. Form dengan confirmation untuk perubahan aturan finansial; konfigurasi scoring harus total 100%. Jangan mengubah transaksi historis secara diam-diam.

## 7. Interaction flows & validation

### 7.1 Rekonsiliasi lintas tanggal

1. Dashboard atau Setoran → pilih pengiriman lama.
2. Baca jumlah belum selesai dan harga snapshot.
3. Input disposisi setiap SKU; tampilkan persamaan qty serta selisih.
4. Tampilkan penjualan terkonfirmasi, status barang, pendapatan bukan hanya kas.
5. Opsional masukkan setoran, sumber akun dan alokasi piutang.
6. Review dua tanggal dan dampak transaksi → submit satu kali → hasil dari server.
7. Arahkan ke tugas berikutnya. Link laporan hari penjualan dan transaksi tanggal kas.

### 7.2 Transaksi kas dan tabungan

Pilih jenis → tanggal → akun → kategori/link sumber → nominal → preview saldo → konfirmasi. Transfer punya akun asal dan tujuan yang berbeda. Pos virtual punya akun sumber dan saldo bebas, bukan rekening fiktif.

### 7.3 Pembayaran utang

Daftar prioritas → detail alasan & data minimum → buka pembayaran → masukkan komponen pokok/bunga/denda → preview saldo kas/sisa kewajiban → review & konfirmasi → riwayat. Jika budget kurang, informasikan sebelum submit dan wajib tinjau; jangan otomatis menarik dari akun terlindungi.

### 7.4 Pattern error dan empty

- Input kurang: error tepat di bawah field, contoh "Jumlah retur melebihi sisa 30 pcs."
- Error data lintas field: summary di atas form + link fokus field bermasalah.
- Network: "Gagal menyimpan. Data input tetap tersedia. Periksa koneksi lalu coba lagi."
- Permission: jelaskan akses tidak tersedia; jangan tampilkan data sensitif.
- Periode dikunci: pesan tanggal dan opsi hubungi Owner atau koreksi sesuai PRD.
- Empty awal: "Belum ada lapak. Tambahkan lapak pertama untuk mencatat distribusi." CTA "Tambah lapak".
- Loading: skeleton pada bentuk dan kolom asli; chart tidak menggambar nilai nol sementara.
- Empty chart: "Belum ada data untuk periode ini".
- Tidak boleh menyembunyikan error di toast saja.
- Draft autosave opsional jika teruji; jangan simpan data ke localStorage tanpa pertimbangan keamanan/privasi. Navigasi meninggalkan perubahan unsaved harus meminta konfirmasi.

## 8. Visualisasi data

| Chart | Data | Aturan |
|---|---|---|
| Omzet & laba | Harian/mingguan/bulanan, periode yang sama | Bar omzet lime; line laba hijau kontras atau biru; sumbu Rp yang sama bila unit sama, nilai negatif terlihat. |
| Arus kas | Masuk dan keluar per tanggal penerimaan/pembayaran | Grouped bars lime dan slate/biru; legend eksplisit; internal transfer tidak masuk arus eksternal. |
| Sisa utang | Riwayat saldo aktual | Line; realisasi berbeda dari proyeksi. |
| Sell-through lapak | Rasio penjualan SKU atau satuan konsisten | Horizontal bar, tampilkan numerator/denominator per lapak dan pending. |
| Rencana pengeluaran | Nominal kewajiban per tanggal/kategori | Daftar tanggal; chart bar hanya bila memudahkan mengidentifikasi beban. |
| Tabungan | Nilai per pos dan target | Progress bar per pos bila ada target; show nominal. |

- Visual berasal dari API/reporting service, bukan nilai hardcoded.
- Tooltip memperlihatkan tanggal, nominal lengkap dan status estimasi. Axis dapat disingkat "Rp500 rb" / "Rp1,2 jt"; aksesibilitas menyediakan ringkasan/tabel.
- Maksimal 2–3 seri dalam satu grafik; utamakan pembanding jelas. Grid tipis, tanpa efek 3D, tanpa area penuh yang mengganggu.
- Gunakan linear/monotone curve yang tidak menyiratkan data yang tidak ada; interval kosong ditampilkan sebagai missing, bukan nol otomatis. Sumbu nol untuk bar bila sesuai.
- Grafik tidak menggantikan status, label nominal, dan alasan keputusan.

## 9. Bahasa dan format angka

- Gunakan Bahasa Indonesia singkat: "Catat setoran", "Retur", "Belum lunas", "Tinjau pembayaran", "Simpan draf".
- **Rupiah:** Rp1.318.000; negatif −Rp50.000; zero Rp0; unknown "—" / "Belum dicatat". Angka ringkas hanya pada chart atau KPI yang tetap punya nilai lengkap pada detail.
- **Tanggal:** 29 Des 2026; waktu 07.30 WIB; periode "1–29 Des 2026".
- **Qty:** 100 pcs, 2 tabung, 1,5 kg; unit selalu tampil. Jumlah lintas SKU/unit bermacam-macam tidak diakumulasi tanpa label.
- **Estimasi:** "Estimasi laba", "Laba provisional — 2 lapak belum selesai", "Potensi omzet", "Perlu konfirmasi".
- **Kas/tabungan:** "Total kas (termasuk tabungan)", "Kas bebas", "Tabungan bagian dari total kas".
- **Utang:** "Sisa pokok", "Bunga/denda terutang", "Minimum jatuh tempo", "Kekurangan dana".
- Hindari teks Inggris generik jika padanan Indonesia jelas; istilah dashboard/retur boleh digunakan karena familiar.

## 10. Accessibility, performance, motion

- Pakai semantic HTML (nav, main, heading, table, label), dialog focus trap dan return focus yang benar; error terkait via aria-describedby.
- Fokus terlihat, navigasi keyboard lengkap, accessible name pada icon-only, tooltip tidak menggantikan label bagi teknologi bantu.
- Status selalu tekstual, contrast AA sebagai target; cek mode mobile dan chart. Label tidak sekadar placeholder.
- Mobile touch target 44px, numeric keyboard untuk qty/nominal, no hover-only actions.
- Transition 120–180ms ease-out untuk hover dan feedback; dialog/drawer 180–220ms. Respect prefers-reduced-motion. Tidak ada animasi angka berlebihan atau page transition lambat.
- Minimalkan layout shift, skeleton stabil, lazy-load chart yang bukan first viewport, server-side pagination, gambar tidak dibutuhkan kecuali logo atau bukti transaksi.
- Buat file bukti privat; thumbnail hanya jika berizin; tampilkan nama/jenis file, batas ukuran validasi dan state upload. Cache shell PWA (P1), jangan cache transaksi privat tanpa rancangan keamanan.

## 11. Struktur implementasi frontend

```text
src/
  app/
    (auth)/login/page.tsx
    (app)/
      layout.tsx
      page.tsx
      products/
      materials/
      production/
      outlets/
      distribution/
      settlements/
      sales/
      finance/
        transactions/
        savings/
        debts/
          priority/
        plans/
      reports/
      settings/
  components/
    layout/       # AppShell, Sidebar, MobileNav, PageHeader
    ui/           # primitive button, input, dialog, table, badge
    data/         # DataTable, MetricCard, DateRangeFilter, StatusBadge
    finance/      # MoneyText, BalanceBreakdown, DebtPriorityRow
    charts/       # RevenueProfitChart, CashFlowChart
    forms/        # CurrencyInput, QuantityInput, LineItemEditor
  features/
    inventory/
    production/
    distribution/
    settlements/
    finance/
    debts/
    reporting/
  lib/
    formatting/  # number/date/currency
    validation/
    permissions/
  styles/
    globals.css   # token tunggal
```

Organisasi detail dapat disesuaikan, tetapi pisahkan primitive, layout, domain UI dan service logika. Komponen domain tidak menghitung ulang aturan PRD yang berbeda dari server. Gunakan icon set Lucide konsisten, stroke 1.75–2 px; ukuran 16–18px untuk table/action, 20px nav. Grafik via library chart, bukan SVG statis hardcoded dari referensi.

### 11.1 Komponen reuse dan front-end contract

- PageHeader dan DataTable memanfaatkan composition, bukan copy-paste halaman dengan styles sendiri.
- Pagination/sort/filter berasal dari query URL dan server response (rows, totalCount, summary, reportingStatus).
- Semua state: idle, loading, empty, error, success, permission denied, locked.
- Mutasi finansial memakai response server (transactionId/status/summary), idempotency key dan invalidation. Tidak mengubah saldo optimistis seolah sudah berhasil.
- Format preview boleh client-side, tetapi server memberikan calculated result resmi.
- Data demo memakai fixture terpisah; saat backend belum terhubung label jelas "Simulasi". Produksi menggunakan persistensi nyata dan tidak ada tombol palsu.

## 12. Checklist QA desain dan implementasi

Sebelum setiap halaman dinyatakan selesai:

- [ ] Struktur, label dan angka sesuai PRD; tidak mencampur kas, laba, omzet, dan piutang.
- [ ] Status provisional, data kosong, tanggal beda, tabungan, dan defisit dapat dibaca.
- [ ] Referensi visual terasa melalui sidebar gelap, aksen lime, tipografi Inter, kartu/tabel yang rapi; tidak menyalin data/branding/komposisi marketing mentah.
- [ ] Tidak ada komponen dekoratif atau teks yang tidak membantu penggunaan.
- [ ] Semua aksi memiliki hasil nyata, konfirmasi server, state loading dan perilaku gagal.
- [ ] Data historis dan harga snapshot tidak ikut berubah karena edit katalog.
- [ ] Cegah pencatatan ulang/duplikasi akibat tombol submit ganda.
- [ ] Desktop 1440px dan 1280px, tablet 768/1024px, mobile 360/390px diuji; tidak ada overlap, clipping nominal atau scroll-x halaman.
- [ ] Mobile rekonsiliasi dan setoran bisa diselesaikan dengan keyboard/touch tanpa kehilangan field utama.
- [ ] Kontras, fokus, screen reader label, dialog dan tab order diuji.
- [ ] Grafik mempunyai unit, legend dan tabel/rincian; data estimasi jelas.
- [ ] Semua filter dan export menggunakan periode yang benar.
- [ ] Error dan empty state menjelaskan tindakan berikutnya.
- [ ] Aplikasi memuat data yang memang diizinkan per role; UI bukan satu-satunya boundary keamanan.
- [ ] Uji alur utama: produksi → distribusi → retur besok → setoran sebagian → kas/piutang/laba → rencana dana → bayar utang → laporan.

## 13. Instruksi untuk coding agent

1. Baca PRD.md lengkap sebelum coding. Jangan membangun dashboard kosong yang hanya berisi kartu dan chart tanpa alur input nyata.
2. Mulai dengan app shell, token dan komponen reusable. Bangun satu vertical slice rekonsiliasi lapak dari database ke UI, lalu modul lain sesuai roadmap.
3. Ikuti design direction di atas, bukan styling default boilerplate atau clone HTML marketing.
4. Buat desktop yang elegan dan mobile yang operasional. Prioritaskan setoran/retur, input cepat, informasi kas, laba, dan utang.
5. Gunakan saldo/produk contoh hanya untuk demo terlabel, bukan data aktual. Jangan mengarang harga khusus lapak, saldo, bunga, nama kreditur, atau kebijakan bisnis.
6. Implementasikan logika PRD dengan validasi server, transaksi atomik, audit dan test; jangan menukar integritas data demi efek visual.
7. Pertahankan navigasi sederhana, ukuran readable, serta satu CTA utama. Jika ada konflik desain, ajukan asumsi untuk validasi Owner.
