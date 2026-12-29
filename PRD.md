# Product Requirements Document — Azza Finance

> **Versi:** 1.0 (draft untuk validasi pemilik usaha)  
> **Produk:** Azza Finance — Sistem Manajemen Keuangan & Distribusi Azza Snack  
> **Tanggal:** 29 Desember 2026  
> **Platform:** Web responsif, Bahasa Indonesia, Rupiah (IDR), zona waktu Asia/Jakarta  
> **Dokumen pasangan:** `DESIGN.md` — panduan UI/UX dan design system  
> **Status:** Siap menjadi acuan implementasi MVP; asumsi bisnis pada bagian 16 perlu dikonfirmasi.

## 1. Ringkasan produk

Azza Snack memproduksi dan menjual berbagai jenis tahu bakso. Produk didistribusikan ke lapak/toko, uang hasil penjualan disetor kembali, dan sisa produk dapat dikembalikan pada pagi berikutnya. Sebagian bahan produksi dibeli untuk lebih dari satu siklus produksi. Usaha juga memiliki tanggungan utang kepada beberapa pihak.

Azza Finance menyatukan alur tersebut dalam satu pencatatan yang dapat menunjukkan laba berdasarkan penjualan aktual, kas yang benar-benar dimiliki, persediaan, piutang lapak, tabungan, kewajiban utang, dan pengeluaran yang akan datang. Aplikasi menyarankan urutan serta nominal pembayaran utang tanpa otomatis memindahkan uang atau menjanjikan bahwa suatu jadwal pelunasan pasti tercapai.

### 1.1 Masalah pengguna

- Data produksi, setoran lapak, retur, pengeluaran, dan utang berpotensi tersebar atau dicatat terpisah.
- Barang yang dikirim belum tentu terjual; uang yang masuk belum tentu seluruh omzet hari itu.
- Pengembalian produk di hari berikutnya menyulitkan perhitungan laba per tanggal produksi.
- Pembelian bahan untuk beberapa hari dapat membuat biaya harian keliru apabila seluruh pembelian langsung dianggap habis.
- Uang kas, tabungan, modal produksi, dan dana pelunasan perlu dibedakan agar kebutuhan mendatang tidak terabaikan.
- Perlu cara transparan menentukan utang yang paling mendesak, dengan mempertimbangkan keterbatasan kas.

### 1.2 Tujuan dan ukuran keberhasilan

| ID | Tujuan | Target penerimaan MVP (usulan) |
|---|---|---|
| OBJ-01 | Satu sumber data penjualan dan distribusi | Setiap pengiriman, rekonsiliasi, dan setoran mempunyai referensi dan riwayat. |
| OBJ-02 | Laba harian lebih akurat | Laporan membedakan perkiraan, hasil terverifikasi, dan data yang belum lengkap. |
| OBJ-03 | Kas dan tabungan dapat direkonsiliasi | Saldo tiap akun sesuai ledger; transfer internal tidak menambah total kas. |
| OBJ-04 | Mengurangi pencatatan berulang | Satu tindakan bisnis yang sah membuat entri stok/piutang/kas terkait secara otomatis tanpa duplikasi. |
| OBJ-05 | Utang lebih terencana | Setiap rekomendasi menampilkan urgensi, alasan, nominal, dan kekurangan dana bila ada. |
| OBJ-06 | Cepat digunakan dalam rutinitas | Target uji pengguna: mencatat retur dan setoran satu lapak dengan beberapa produk dalam ≤2 menit setelah familiar. |

Angka target di atas adalah kriteria desain dan uji pengguna, bukan hasil pengukuran yang telah terjadi.

### 1.3 Bukan tujuan MVP

POS kasir penuh, toko online publik, marketplace, payroll, integrasi rekening bank otomatis, transfer uang otomatis, pajak otomatis, ERP menyeluruh, multi-cabang, multi-mata uang, AI prediction, dan rekomendasi investasi. Modul ini hanya menyediakan laporan internal manajemen, bukan pengganti laporan akuntansi/audit profesional.

## 2. Pengguna dan akses

| Peran | Hak utama |
|---|---|
| Owner / Pemilik | Semua data; mengelola akses, utang, tabungan, konfigurasi, laporan, koreksi, penutupan dan buka ulang periode. |
| Operator | Input pembelian, produksi, distribusi, retur, setoran, penjualan langsung, dan pengeluaran sesuai izin; melihat data yang dibutuhkan operasional. Tidak mengubah aturan utang, saldo awal, membuka periode terkunci, atau mengelola pengguna. |
| Viewer (P1, opsional) | Akses baca sesuai izin. |

MVP mendukung satu usaha dan satu gudang utama, dengan banyak lapak. Owner dapat menjalankan semua tugas tanpa harus membuat akun operator. Lapak bukan pengguna login pada MVP. Semua akses harus terisolasi per usaha dan diperiksa di server.

## 3. Data awal yang diberikan

### 3.1 Katalog dan skenario semua produk terjual

| Produk (nama dari sumber; satuan perlu konfirmasi) | Jumlah | Harga per satuan | Potensi omzet |
|---|---:|---:|---:|
| Tahu Bakso | 300 | Rp2.200 | Rp660.000 |
| Tahu Topping | 14 | Rp11.000 | Rp154.000 |
| Tahu Cabai | 80 | Rp4.500 | Rp360.000 |
| T. Topping B | 80 | Rp1.800 | Rp144.000 |
| **Total** | — | — | **Rp1.318.000** |

### 3.2 Daftar modal/pembelian pada data sumber

| Nama sumber | Jumlah | Harga | Total |
|---|---:|---:|---:|
| Tahu Putih | 150 | Rp1.250 | Rp187.500 |
| Tahu Pong | 12 | Rp10.000 | Rp120.000 |
| Plastik + saus | 1 | Rp100.000 | Rp100.000 |
| Minyak | 2 | Rp20.000 | Rp40.000 |
| LPG | 2 | Rp20.000 | Rp40.000 |
| Gilingan | 1 | Rp340.000 | Rp340.000 |
| FC dll. | 1 | Rp10.000 | Rp10.000 |
| T. Ayam | 1 | Rp20.000 | Rp20.000 |
| Cabai | 1 | Rp20.000 | Rp20.000 |
| **Total** | — | — | **Rp877.500** |

Jika seluruh pembelian tersebut memang habis pada satu siklus produksi, semua produk terjual sesuai harga, dan tidak ada biaya tambahan, surplus produksi = Rp1.318.000 − Rp877.500 = **Rp440.500**, margin sekitar 33,42%. Untuk 30 siklus atau hari produksi identik: Rp13.215.000. Ini **simulasi**, bukan laba bersih aktual, target bayar utang, atau jaminan penjualan. Frekuensi penggunaan bahan dan satuan produk belum diketahui. Jangan menanamkan angka-angka ini sebagai data transaksi aktual; gunakan katalog contoh yang bisa diimpor atau dihapus dalam mode demo.

## 4. Alur kerja utama

```mermaid
flowchart TD
  A[Pembelian / saldo awal bahan] --> B[Stok bahan]
  B --> C[Produksi: input pemakaian dan hasil]
  C --> D[Stok produk jadi + biaya batch]
  D --> E[Distribusi konsinyasi ke lapak]
  D --> F[Penjualan langsung jika digunakan]
  E --> G[Rekonsiliasi: terjual, retur layak, rusak, masih dititipkan]
  G --> H[Penjualan dan piutang lapak]
  G --> I[Retur layak kembali ke stok]
  G --> J[Produk rusak menjadi kerugian]
  H --> K[Setoran uang dan alokasi ke tagihan]
  F --> L[Kas / piutang sesuai metode jual]
  K --> L
  L --> M[Ledger: kas, bank, tabungan]
  M --> N[Estimasi modal dan pengeluaran]
  M --> O[Prioritas utang dan rencana pembayaran]
  C --> P[Laporan biaya dan laba]
  H --> P
  F --> P
  J --> P
```

### 4.1 Rutinitas pagi (hari H)

1. Buka Dashboard → tugas rekonsiliasi hari H−1 atau pengiriman yang lebih lama.
2. Pilih lapak, lalu lihat item yang masih belum direkonsiliasi per pengiriman/batch.
3. Input jumlah terjual, retur layak, retur rusak/hilang terverifikasi dan jumlah tersisa di lapak; pilih tanggal penjualan yang sebenarnya jika diketahui.
4. Input setoran uang yang diterima (bisa nol atau sebagian), akun penerima, tanggal, catatan, bukti opsional.
5. Preview sistem: nilai penjualan, piutang, selisih barang, uang diterima dan status. Konfirmasi.
6. Produk layak kembali ke stok sesuai lot dan masa layak jual; produk rusak tidak masuk stok layak. Data penjualan pada periode asli diperbarui, uang masuk tercatat pada tanggal penerimaan.
7. Input produksi baru dan distribusi hari H; jangan menimpa pengiriman lama yang masih terbuka.

### 4.2 Rutinitas akhir hari

- Tambah transaksi kas yang tidak berasal dari modul lain.
- Lihat penjualan/laba provisional versus terverifikasi, saldo per akun dan status lapak.
- Verifikasi saldo fisik bila diperlukan; koreksi harus beralasan.
- Buat rencana dana untuk kebutuhan produksi, tabungan, dan kewajiban mendatang.
- Tutup buku saat data cukup lengkap. Jika rekonsiliasi besok belum terjadi, hari tetap provisional; penutupan final dilakukan setelah informasi lengkap atau pengecualian disetujui Owner.

## 5. Cakupan fitur dan kebutuhan fungsional

**P0:** wajib untuk MVP. **P1:** lanjutan setelah MVP valid. Semua aksi perubahan data memiliki validasi, status loading, pesan sukses/gagal, dan catatan audit sesuai peran.

| ID | Prioritas | Modul | Kebutuhan / hasil |
|---|---|---|---|
| FR-01 | P0 | Autentikasi | Login, logout, pemulihan akses, pembatasan peran dan usaha. |
| FR-02 | P0 | Pengaturan awal | Nama usaha, akun kas/bank/tabungan, saldo pembukaan, unit produk, stok pembukaan beserta biaya, utang dan piutang awal, konfigurasi hari operasi. |
| FR-03 | P0 | Katalog | Kelola produk, bahan, satuan, harga default, SKU opsional, status aktif. Harga historis tidak berubah saat master diubah. |
| FR-04 | P0 | Lapak | Kelola kontak, status, model penjualan, harga setoran per SKU, kesepakatan/jadwal setor. Riwayat pengiriman tetap ada ketika lapak nonaktif. |
| FR-05 | P0 | Pembelian bahan | Input tanggal, qty, unit, harga, biaya terkait, tunai/kredit. Pembelian tunai menimbulkan arus kas keluar; kredit menambah kewajiban terkait, bukan kas keluar. |
| FR-06 | P0 | Stok bahan | Catat penerimaan, pemakaian, koreksi, saldo dan biaya persediaan. Alert stok rendah opsional jika batas ditentukan. |
| FR-07 | P0 | Produksi | Buat batch per hari dan varian produk, bahan terpakai, biaya langsung, hasil aktual, biaya per unit (aktual/estimasi). Batch diposting hanya sekali. |
| FR-08 | P0 | Stok produk | Stok ready, dititipkan, terjual, retur layak, rusak/hilang; lot produksi dan pergerakan barang; cegah stok negatif. |
| FR-09 | P0 | Distribusi | Pilih lapak dan beberapa SKU/lot, jumlah, harga setoran snapshot, tanggal, catatan. Memindahkan stok; konsinyasi belum mengakui omzet. |
| FR-10 | P0 | Retur & rekonsiliasi | Proses pengiriman terbuka, termasuk sebagian dan hari berikutnya; validasi kuantitas, simpan pemakaian lot; sisa masih di lapak tetap terbuka. |
| FR-11 | P0 | Setoran & piutang | Terima uang terpisah dari penjualan; alokasikan ke satu/banyak tagihan sesuai lapak; dukung sebagian, lebih bayar, setoran awal belum dialokasikan, dan pelunasan. |
| FR-12 | P0 | Penjualan langsung | Pencatatan transaksi penjualan sederhana tanpa lapak (jika dipakai), qty, harga snapshot, kas/piutang, HPP dan pengurangan stok. Bukan POS lengkap. |
| FR-13 | P0 | Kas & transaksi | Catat pemasukan/pengeluaran manual yang tidak otomatis dari modul, kategori, akun, sumber, tanggal, status dan bukti opsional. Riwayat dapat dicari/filter. |
| FR-14 | P0 | Tabungan | Kelola akun tabungan atau pos/kantong virtual; set target opsional; transfer antar-akun, earmark dana, penarikan. Tidak dianggap pendapatan/beban. |
| FR-15 | P0 | Utang | Kreditur, saldo pokok awal, biaya/bunga/denda terutang, jadwal atau kesepakatan, minimum, risiko, pembayaran sebagian, riwayat, perubahan jadwal. |
| FR-16 | P0 | Rencana pengeluaran | Rencanakan kebutuhan dengan nominal, tanggal, kategori, wajib/tidak, status, dan referensi utang bila terkait. Link setiap realisasi untuk mencegah penghitungan ganda. |
| FR-17 | P0 | Prioritas utang | Urutkan kewajiban berdasarkan aturan wajib dan skor; tampilkan alasan, data kurang, nominal minimum/terutang, saran bayar, sisa dan kekurangan kas. |
| FR-18 | P0 | Alokasi dana | Simulasikan modal produksi, pengeluaran wajib non-utang, cadangan, kewajiban utang dan tabungan tambahan; rekomendasi tanpa transaksi sampai dikonfirmasi terpisah. |
| FR-19 | P0 | Dashboard | Ringkasan kas aktual, tabungan, penjualan, laba, piutang, utang, tugas rekonsiliasi dan jatuh tempo; filter periode yang konsisten. |
| FR-20 | P0 | Laporan | Rekap produksi, penjualan per produk/lapak, distribusi/retur, biaya, laba-rugi internal, kas, utang, tabungan dan piutang; drill-down sumber data. |
| FR-21 | P0 | Penutupan & audit | Status hari provisional/terverifikasi/terkunci; draft dapat diubah, posting melalui reversal/koreksi; catat siapa/kapan/alasan. |
| FR-22 | P0 | Ekspor | CSV UTF-8 dari tabel/laporan dengan periode dan kolom lengkap; hasil dapat dibuka di spreadsheet; filter tetap berlaku. |
| FR-23 | P1 | Notifikasi | Pengingat jatuh tempo, setoran belum lengkap, stok rendah, dan potensi defisit. Reminder dalam aplikasi; push opsional. |
| FR-24 | P1 | Peramalan | Proyeksi kas 7/30/90 hari berdasarkan penjualan historis, tagihan, pengeluaran dan tiga skenario dengan asumsi transparan. |
| FR-25 | P1 | Resep & otomatisasi | BOM/resep per SKU, unit conversion lanjutan, saran alokasi produksi dan pembelian, pemindaian bukti. |
| FR-26 | P1 | Ekspor & PWA | XLSX/PDF yang siap cetak, pemasangan PWA, cache shell. Offline posting/sinkronisasi hanya setelah mekanisme konflik dan duplikasi teruji. |

### 5.1 Status utama

| Entitas | Status/aturan |
|---|---|
| Batch produksi | Draft → Posted → Reversed (koreksi). Draft dapat diubah, posted tidak boleh dihapus. |
| Distribusi | Draft → Open → Partial → Reconciled; Cancelled hanya sebelum posting atau reversal sah. |
| Rekonsiliasi | Draft → Posted → Reversed. Setiap posting memiliki qty per disposisi; retur layak bisa ditahan dalam karantina sebelum diterima ke stok. |
| Tagihan lapak | Unpaid / Partial / Paid; Credit balance dicatat sebagai saldo belum dialokasikan, bukan utang penjualan negatif. |
| Utang / kewajiban | Active / Settled; tagihan cicilan Upcoming / Due / Overdue / Partial / Paid. Utang sengketa atau dinegosiasi diberi flag, bukan otomatis diabaikan. |
| Rencana pengeluaran | Planned → Reserved (opsional) → Realized; Cancelled. Rencana bukan posting ledger. |
| Hari laporan | Provisional / Verified / Locked. Unlock hanya Owner dengan alasan. |

## 6. Aturan bisnis: distribusi, retur, dan setoran

- **BR-01:** simpan tanggal produksi, tanggal pengiriman, tanggal penjualan (atau tanggal operasional yang disepakati), tanggal rekonsiliasi, tanggal uang diterima, serta timestamp pencatatan secara terpisah. Perhitungan tanggal mengikuti Asia/Jakarta. Retur besok tidak otomatis berarti penjualan besok.
- **BR-02:** setiap item pengiriman mencatat produk, lot, qty, harga setoran snapshot. Perubahan katalog tidak mengubah transaksi sebelumnya. Harga per lapak bisa berbeda.
- **BR-03:** pada konsinyasi, saat kirim stok berubah lokasi, tidak ada omzet atau kas. Omzet diakui atas qty terjual yang terkonfirmasi. Bila ada model jual putus, gunakan transaksi penjualan, bukan alur konsinyasi.
- **BR-04:** untuk setiap item, qty kirim = kumulatif qty terjual + qty retur layak + qty rusak/hilang terverifikasi + qty tersisa di lapak. Qty negatif, duplikat, atau jumlah melampaui stok ditolak. Kuantitas yang belum diketahui tidak boleh dipaksa menjadi terjual.
- **BR-05:** jika lapak memberikan laporan akhir lengkap, qty terjual boleh dihitung dari kirim dikurangi retur/rusak/sisa; operator harus mengonfirmasi sebelum posting. Jika laporan belum lengkap, hanya penjualan yang telah dipastikan yang diposting.
- **BR-06:** retur layak tetap membawa biaya lot asal. Produk rusak/hilang dicatat kerugian pada tanggal kejadian yang diketahui; perlakuan di periode lama harus tunduk pada penguncian hari.
- **BR-07:** komisi lapak, jika ada, dicatat satu kali: gunakan harga setoran neto sebagai pendapatan Azza Snack untuk model internal, atau harga bruto dan komisi terpisah jika model bruto digunakan; jangan keduanya. MVP default harga setoran neto, perlu konfirmasi.
- **BR-08:** setoran bisa sebelum, bersamaan, atau setelah laporan penjualan. Setoran awal menambah kas dan saldo belum dialokasikan; saat tagihan terbentuk, alokasikan tanpa kas masuk kedua. Satu setoran hanya dialokasikan pada tagihan lapak yang sama dan total alokasi tidak boleh melampaui jumlah setoran/tagihan.
- **BR-09:** selisih setoran tidak otomatis dianggap kehilangan. Tampilkan alasan/koreksi, piutang, atau kredit belum dialokasikan. Koreksi refund/void melalui entri berlawanan dengan tautan sumber dan izin.
- **BR-10:** transaksi dari modul produksi, retur, utang, dan setoran terhubung melalui ID sumber unik. Jangan menawarkan tombol tambah transaksi kedua untuk kejadian yang sama.

### 6.1 Contoh rekonsiliasi lintas hari

Senin: 100 Tahu Bakso dititipkan dengan harga setoran Rp2.200. Selasa pagi dilaporkan 85 terjual, 12 retur layak, 3 rusak, 0 tersisa; semua penjualan dikonfirmasi untuk Senin. Setoran Selasa Rp150.000.

| Hasil | Nilai |
|---|---:|
| Penjualan Senin | 85 × Rp2.200 = Rp187.000 |
| Kas masuk Selasa | Rp150.000 |
| Piutang lapak tersisa | Rp37.000 |
| Retur kembali ke stok | 12 unit pada biaya lot asal, jika dinyatakan layak |
| Kerugian stok | 3 × biaya unit lot tersebut |
| Sisa di lapak | 0 |

Apabila esok hanya 50 unit terkonfirmasi dan 20 kembali, sedangkan 30 unit masih ada di toko, penjualan hanya 50 unit. Pengiriman tetap terbuka untuk sisa 30 unit. Laporan yang belum lengkap wajib ditandai provisional.

## 7. Produksi, persediaan, dan laba

### 7.1 Modal pembelian vs biaya pemakaian

- Gunakan biaya rata-rata bergerak (moving weighted average) per bahan pada MVP: nilai stok lama + nilai pembelian bersih, dibagi qty setelah penerimaan. Biaya pembelian mencakup biaya yang langsung terkait jika dicatat.
- Pemakaian bahan = qty aktual × biaya per unit saat pemakaian. Estimasi pemakaian untuk LPG/minyak/kemasan yang sulit diukur boleh menggunakan pembagian siklus/hari, tetapi diberi label estimasi dan direkonsiliasi agar tidak melebihi stok/nilai pembelian.
- Unit stok baku (pcs, gram, ml, paket, tabung, dll.) wajib ditetapkan. Konversi unit yang belum diketahui harus dikonfirmasi, bukan ditebak.
- Produksi mengubah bahan jadi produk; biaya bahan tidak langsung dihitung lagi sebagai pengeluaran laba saat produk terjual. Pembayaran pembelian adalah arus kas.
- Jika satu batch menghasilkan banyak SKU, pemilik mengisi alokasi biaya per SKU atau dasar alokasi yang terdokumentasi; total biaya dialokasikan harus sama dengan total biaya batch. MVP mendukung alokasi manual tervalidasi. HPP produk tidak boleh diasumsikan sama.
- Biaya langsung batch (tenaga kerja langsung, gas, kemasan, dsb.) dibebankan ke batch hanya jika belum termasuk pemakaian bahan yang sudah dihitung.
- Penjualan/kerusakan mengambil biaya unit snapshot lot. Retur layak tidak menjadi beban; stok tertahan tetap persediaan. Lot dan biaya produk tidak berubah akibat harga jual baru.
- Apabila modal atau alokasi biaya belum lengkap, jangan tampilkan laba sebagai angka final; tampilkan provisional dengan indikator biaya yang belum dimasukkan.

### 7.2 Rumus laporan

| Metrik | Rumus / penjelasan |
|---|---|
| Potensi omzet | Qty produksi yang direncanakan × harga setoran/penjualan asumsi. Tidak termasuk dalam omzet aktual. |
| Omzet aktual | Σ (qty terjual terverifikasi × snapshot harga setoran/jual) − diskon/refund yang sah. |
| HPP terjual | Σ (qty terjual × biaya unit lot historis), disesuaikan retur penjualan yang sah. |
| Laba kotor | Omzet aktual − HPP terjual. |
| Laba bersih internal | Laba kotor − biaya operasional periode − kerugian stok − bunga/denda terutang yang diakui pada periode + pendapatan non-operasional yang relevan. Biaya yang sudah masuk HPP tidak dikurangkan lagi. |
| Uang masuk aktual | Penerimaan kas dari eksternal pada tanggal cash flow (termasuk setoran; klasifikasi penjualan, pinjaman, modal, dan lainnya). |
| Uang keluar aktual | Pembayaran kas eksternal pada tanggal cash flow (pembelian, biaya, pokok/bunga utang, penarikan pemilik, dan lainnya). |
| Saldo akun | Saldo pembukaan + Σ entri masuk − Σ entri keluar dari ledger posted. |
| Total kas usaha | Σ saldo semua akun kas/bank/tabungan aktif dan nonaktif yang masih bersaldo; transfer internal neto nol. |
| Piutang lapak | Total tagihan sah − alokasi pembayaran − kredit/koreksi resmi. Tidak dikurangi uang belum teralokasi sampai alokasi dilakukan. |
| Total sisa utang | Σ sisa pokok + bunga/denda/biaya yang sudah menjadi kewajiban namun belum dibayar. |

Contoh: setoran atas penjualan kemarin menambah kas hari ini, bukan laba hari ini. Pembayaran pokok utang mengurangi kas dan kewajiban, bukan laba. Penarikan pemilik tidak diklasifikasikan sebagai biaya operasional. Saldo awal adalah posisi pembukaan, bukan pendapatan.

### 7.3 Status estimasi dan penutupan

- Laporan provisional jika ada pengiriman terkait terbuka, biaya batch tidak lengkap, atau periode belum direkonsiliasi.
- Tampilkan penjualan terverifikasi yang sudah diketahui terpisah dari potensi penjualan; jangan menganggap transaksi yang belum lengkap bernilai nol terverifikasi.
- Owner dapat memverifikasi setelah pengecekan, kemudian mengunci. Perubahan periode terkunci memerlukan unlock dan alasan, atau koreksi periode kini yang mengacu transaksi asal tanpa mengubah laporan terkunci.
- Filter penjualan/laba menggunakan tanggal pengakuan penjualan, biaya sesuai periode; filter kas menggunakan tanggal uang masuk/keluar. Dashboard menyatakan basis tanggal.

## 8. Kas, tabungan, dan rencana pengeluaran

### 8.1 Jenis akun dan ledger

Akun riil: kas tunai, rekening bank, dompet digital, akun tabungan. Pos virtual: label alokasi dalam satu akun riil, misalnya cadangan produksi, pelunasan utang, dana darurat. Pos virtual bukan uang tambahan.

- Ledger berbasis transaksi posted dan entri akun bertanda masuk/keluar; setiap sumber bisnis memiliki key idempotensi. Transfer memiliki kedua sisi jumlah identik dan satu transaction_id, sehingga total kas tidak berubah.
- Owner menentukan saldo pembukaan dan nilai stok pada tanggal cutover. Saldo negatif akibat posting biasa ditolak bila akun tidak diizinkan overdraft; koreksi saldo fisik/rekonsiliasi dicatat dengan alasan.
- Transfer ke akun tabungan riil dan earmark pos virtual harus dibedakan. Tampilkan total tabungan tanpa menghitung akun riil dan pos virtual yang dananya sama dua kali.
- Rencana pengeluaran memuat tanggal, estimasi, kewajiban, akun/pos yang mendanai, sumber referensi (terutama tagihan utang), status dan realisasi. Reservasi tidak langsung mengubah saldo.
- Perubahan/reversal entri ledger mengoreksi saldo, stok, piutang atau utang yang terkait secara atomik; tidak menghapus jejak.

### 8.2 Alokasi kas (bukan laba)

Owner memilih horizon, default 7 hari. Sistem menghitung:

```text
Kas aktual = total saldo akun yang dapat dipakai
Dana terlindungi = tabungan terkunci/cadangan yang tidak diizinkan dipakai
Kebutuhan operasi = modal produksi + pengeluaran wajib non-utang yang belum didanai
Kas untuk utang = max(0, Kas aktual - Dana terlindungi - Kebutuhan operasi)
Kekurangan operasi = max(0, Dana terlindungi + Kebutuhan operasi - Kas aktual)
```

- Setiap rupiah harus hanya memiliki satu perlakuan: jika sebuah kebutuhan sudah didanai oleh pos khusus, kurangi hanya bagian yang belum didanai; bila tabungan terkunci sudah dikeluarkan dari kas aktual, jangan kurangi lagi.
- Dana khusus utang yang memang diizinkan dipakai masuk kas untuk utang, dengan batas tujuan/akun. Rencana pembayaran utang tidak dikurangkan sebagai kebutuhan non-utang lalu dikurangkan lagi sebagai utang.
- Kewajiban operasi yang sudah direalisasi tidak masuk rencana belum bayar. Proyeksi penerimaan tidak dianggap kas aktual; tampilkan simulasi terpisah.
- Setelah kewajiban minimum dan pengeluaran kritis dipenuhi sesuai rencana, Owner dapat mengalokasikan sisa untuk tabungan baru atau pembayaran tambahan. Sistem tidak memaksakan persentase.
- Jika kas kurang, tampilkan nominal defisit, item yang tidak tertutup, dan opsi penyesuaian rencana untuk ditinjau. Tidak ada pembayaran/transfer otomatis.

## 9. Debt Priority Engine

### 9.1 Data utang dan kewajiban

Per kreditur/kontrak: nama dan kontak, tipe (supplier, bank/lembaga, individu, keluarga, lain), nominal pokok, tanggal mulai, saldo awal bila utang lama, mata uang IDR, aturan bunga/denda, tenor/jatuh tempo, minimal pembayaran, kesepakatan pembayaran, dampak operasional, risiko, catatan dan bukti opsional. Data sensitif akses Owner.

Satu utang dapat mempunyai banyak jadwal kewajiban. Prioritas dinilai pada kewajiban/tonggak bayar yang belum dilunasi, bukan semata total pokok. Jika jadwal tidak diketahui, tampilkan "Perlu konfirmasi"; jangan mengarang bunga atau tanggal. Pembayaran memiliki tanggal, nominal, pemecahan pokok/bunga/denda menurut kesepakatan, akun, alokasi kewajiban, dan bukti.

### 9.2 Aturan keras sebelum skor

1. Identifikasi pembayaran minimum yang telah jatuh tempo dan kewajiban yang jatuh tempo dalam horizon, serta risiko penghentian pasokan/operasi yang terdokumentasi.
2. Bagi jenis kewajiban menjadi **wajib/berisiko kritis**, **terjadwal normal**, atau **pembayaran tambahan fleksibel**. Kewajiban minimum tidak boleh diabaikan hanya karena skor lain lebih tinggi.
3. Jika total minimum/keperluan kritis melampaui anggaran kas untuk utang, tampilkan defisit dan daftar konflik; tandai "perlu tinjauan owner". Urutan skornya hanya bantuan, bukan keputusan final.
4. Jika dana cukup, alokasikan minimum jatuh tempo dahulu; sisanya dapat dipakai untuk pembayaran tambahan sesuai urutan skor apabila ketentuan kreditur mengizinkan.
5. Selalu simpan aturan, bobot, hasil, dasar data, alasan dan waktu kalkulasi. Owner dapat mengubah prioritas dengan alasan.

### 9.3 Skor berbobot (konfigurasi awal usulan)

Setiap faktor bernilai 0–100, dan bobot total tepat 100%.

| Faktor | Bobot | Usulan skala |
|---|---:|---|
| Urgensi jatuh tempo | 30% | Lewat tempo/tempo hari ini=100; 1–3 hari=90; 4–7=70; 8–30=40; >30=10; tidak diketahui=perlu konfirmasi. |
| Dampak operasional | 30% | 0 tidak berdampak, 25 rendah, 50 sedang, 75 tinggi, 100 kritis/terdokumentasi. |
| Risiko & denda | 20% | 0 tidak ada, 25 rendah, 50 sedang, 75 tinggi, 100 konsekuensi kritis; input berdasarkan ketentuan nyata. |
| Biaya bunga relatif | 10% | 0 tidak ada, 25 rendah, 50 sedang, 75 tinggi, 100 sangat tinggi relatif terhadap kewajiban tercatat. Band/equivalence atas periode sama ditetapkan Owner; tanpa data jangan diasumsikan nol. |
| Komitmen pembayaran | 10% | 0 belum ada jadwal yang disepakati, 25 fleksibel, 50 terjadwal, 75 komitmen dekat, 100 kewajiban segera yang telah disepakati. |

`score = urgency*0.30 + operatingImpact*0.30 + risk*0.20 + interest*0.10 + commitment*0.10`

Klasifikasi: **Kritis ≥80**, **Tinggi ≥60 dan <80**, **Sedang ≥40 dan <60**, **Rendah <40**. Tier wajib pada §9.2 mengalahkan klasifikasi skor. Faktor tak diketahui menghasilkan skor provisional dengan flag dan rentang minimum/maksimum kontribusi faktor yang hilang; tidak dipakai untuk menyatakan kewajiban aman. Tie-break dalam tier: jatuh tempo lebih dekat → saldo minimum yang perlu dipenuhi → ID stabil.

### 9.4 Algoritma dan rekomendasi

```text
Input: saldo/pos, protected funds, rencana non-utang, kewajiban, horizon
1. Hitung budget aktual tanpa double counting menurut §8.2.
2. Bentuk daftar kewajiban aktif; catat data kurang, risiko dan jumlah minimum.
3. Pisahkan tier wajib, terjadwal, fleksibel; hitung skor dan alasan dalam setiap tier.
4. Hitung kebutuhan minimum/urgensi pada horizon.
5. Jika minimum > budget: hitung defisit, rekomendasi simulasi serta kekurangan per item;
   status review; jangan menjalankan pembayaran otomatis.
6. Jika cukup: cadangkan minimum, urutkan kandidat tambahan, batasi alokasi pada
   sisa kewajiban/ketentuan bayar/tujuan dana, jangan melebihi budget.
7. Return urutan, alasan, jumlah saran, due date, min, sisa,
   saldo tersisa, kebutuhan yang belum tertutup, versi aturan dan timestamp.
8. Owner meninjau → konfirmasi transaksi pembayaran terpisah → ledger + saldo utang.
```

Contoh fiktif: kas untuk utang Rp700.000, kewajiban minimum supplier Rp500.000 dan cicilan Rp400.000. Defisit minimum Rp200.000; aplikasi menampilkan keduanya dan meminta keputusan Owner. Tidak boleh menyebut salah satu otomatis lunas hanya berdasarkan skor atau meminjam/menarik tabungan terkunci tanpa persetujuan.

## 10. Informasi arsitektur dan rute

| Rute | Halaman | Aksi utama |
|---|---|---|
| `/login` | Masuk | Login |
| `/` | Dashboard | Catat transaksi / lanjutkan rekonsiliasi |
| `/production` | Produksi | Tambah batch |
| `/products` | Katalog produk | Tambah produk |
| `/materials` | Bahan baku & stok | Pembelian / pemakaian |
| `/outlets` | Lapak & toko | Tambah lapak |
| `/distribution` | Distribusi | Buat pengiriman |
| `/settlements` | Setoran & retur | Rekonsiliasi |
| `/sales` | Penjualan langsung | Catat penjualan |
| `/finance/transactions` | Transaksi | Catat uang masuk/keluar |
| `/finance/savings` | Tabungan | Transfer atau alokasikan |
| `/finance/debts` | Utang | Tambah utang / bayar |
| `/finance/debts/priority` | Prioritas utang | Hitung rencana |
| `/finance/plans` | Rencana pengeluaran | Tambah rencana |
| `/reports` | Laporan | Ekspor CSV |
| `/settings` | Pengaturan | Kelola akun, aturan, akses |

Detail route menggunakan ID stabil, contoh `/outlets/[id]` dan `/finance/debts/[id]`. Navigasi dan komposisi visual dijelaskan pada DESIGN.md.

## 11. Model data konseptual

Nama tabel adalah saran implementasi, bukan skema migrasi final. Semua record domain membawa `business_id`, timestamps, pembuat/pengubah yang sesuai; uang IDR integer Rupiah (atau NUMERIC untuk biaya unit), qty NUMERIC dengan skala terdefinisi. PK UUID; foreign key dan constraint wajib.

| Entitas | Field inti & relasi |
|---|---|
| businesses, profiles, memberships | Profil usaha, zona waktu, anggota/peran dan permissions; terkait identitas Auth. |
| products, materials, units | Nama, satuan, status, harga default, unit conversion. |
| outlets, outlet_prices | Kontak, model, jadwal; lapak × produk × harga default, periode efektif. |
| purchases, purchase_lines | Supplier, tanggal, status, jenis pembayaran, material, qty, harga dan nilai; referensi ledger / utang bila kredit. |
| production_batches, production_inputs, production_outputs | Tanggal, status, bahan/qty/biaya snapshot, output SKU/qty/biaya lot, biaya langsung, basis alokasi. |
| inventory_movements | Item, unit, lot, lokasi asal/tujuan, qty, biaya, jenis, source_id, timestamp, reversal. |
| distributions, distribution_lines | Lapak, tanggal, status, lot, qty dan harga snapshot. |
| reconciliations, reconciliation_lines | Pengiriman, tanggal penjualan, tanggal rekonsiliasi, qty terjual/retur layak/rusak, sisa, kondisi, catatan. |
| sales, sale_lines | Kanal, tanggal pengakuan, lapak jika ada, sumber rekonsiliasi atau penjualan langsung, qty, price snapshot, HPP. |
| receivables | Lapak / pelanggan, sale_id, nominal, tanggal, status jatuh tempo, koreksi. |
| receipts, receipt_allocations | Lapak/pelanggan, tanggal terima, akun, amount, source; pembagian ke receivables. |
| accounts | Nama, tipe, saldo awal melalui transaksi pembukaan, status, kebijakan penggunaan dana. |
| cash_transactions, ledger_entries | Jenis transaksi, referensi sumber, business_date, idempotency_key, akun, direction, amount, reversal_of. Transfer dua sisi. |
| savings_pockets, pocket_movements | Akun sumber atau akun tabungan fisik (jangan ganda), tujuan, target, reservasi, status, alokasi/pelepasan. |
| creditors, debts | Pihak, tanggal mulai, pokok, tipe, ketentuan, status, risiko. |
| debt_obligations, debt_payments, debt_payment_allocations | debt_id, jatuh tempo, minimum, pokok/bunga/denda terutang, jumlah bayar per komponen, reference ledger dan kewajiban. |
| expense_plans | Tanggal, nominal, kategori, wajib, funding pocket, source obligation bila ada, status dan realization reference. |
| priority_rules, allocation_runs | Versi bobot, horizon, input/snapshot, urutan, nominal, alasan, defisit, override oleh Owner. |
| reporting_days, audit_logs | Tanggal, persetujuan/locked status, aksi, actor, before/after dengan redaksi data sensitif, alasan. |

```mermaid
erDiagram
  BUSINESSES ||--o{ MEMBERSHIPS : has
  PRODUCTS ||--o{ PRODUCTION_OUTPUTS : produced_as
  PRODUCTION_BATCHES ||--o{ PRODUCTION_INPUTS : consumes
  MATERIALS ||--o{ PRODUCTION_INPUTS : used_in
  PRODUCTION_BATCHES ||--o{ PRODUCTION_OUTPUTS : creates
  OUTLETS ||--o{ DISTRIBUTIONS : receives
  DISTRIBUTIONS ||--o{ DISTRIBUTION_LINES : contains
  PRODUCTION_OUTPUTS ||--o{ DISTRIBUTION_LINES : provides_lot
  DISTRIBUTION_LINES ||--o{ RECONCILIATION_LINES : reconciled_by
  RECONCILIATIONS ||--o{ RECONCILIATION_LINES : contains
  SALES ||--o{ SALE_LINES : contains
  SALES ||--o| RECEIVABLES : creates
  RECEIVABLES ||--o{ RECEIPT_ALLOCATIONS : settled_by
  RECEIPTS ||--o{ RECEIPT_ALLOCATIONS : allocates
  CASH_TRANSACTIONS ||--o{ LEDGER_ENTRIES : posts
  ACCOUNTS ||--o{ LEDGER_ENTRIES : records
  CREDITORS ||--o{ DEBTS : owns
  DEBTS ||--o{ DEBT_OBLIGATIONS : schedules
  DEBT_PAYMENTS ||--o{ DEBT_PAYMENT_ALLOCATIONS : allocates
  DEBT_OBLIGATIONS ||--o{ DEBT_PAYMENT_ALLOCATIONS : receives
```

Model relasi di atas menunjukkan inti proses; foreign key operasional dan constraint lintas entitas tetap harus ditetapkan pada migrasi.

### 11.1 Service boundaries

- InventoryService: pembelian, pergerakan stok, biaya rata-rata, batch, lot, koreksi.
- DistributionService / SettlementService: kirim, disposisi, pengakuan penjualan, tagihan, rekonsiliasi parsial.
- LedgerService: posting kas/transfer, idempotensi, saldo, reversal. ReceiptService dan DebtPaymentService memanggil service ini; UI bukan penulis ledger langsung.
- CostingService / ReportingService: HPP dan laporan per periode; nilai estimasi eksplisit.
- DebtPriorityService / AllocationService: kalkulasi deterministik, versi konfigurasi dan snapshot.
- AuditService: catat perubahan dan akses/koreksi penting.

Posting multi-entitas harus satu database transaction, termasuk constraint saldo dan stok, agar tidak ada update setengah selesai saat koneksi gagal. Gunakan optimistic concurrency/version check, unique source key dan server authorization. Nilai finansial dihitung ulang di server; UI hanya preview.

## 12. Arsitektur teknis yang diusulkan

- **Frontend:** Next.js App Router, React, TypeScript strict; Tailwind CSS untuk tokens, komponen shadcn/ui yang disesuaikan, Lucide, Recharts.
- **Backend:** Next.js server actions/API atau Supabase RPC untuk operasi atomik, PostgreSQL sebagai database utama, Supabase Auth dan Storage (bukti privat). Jangan campur beberapa pola mutasi tanpa alasan.
- **Validasi:** Zod di boundary client/server, constraint database dan Row Level Security. Hindari logika keuangan inti yang hanya berjalan di client.
- **Query:** server-side pagination/filter/sort, cache invalidation setelah posting. URL query untuk filter laporan; loading dan error terlihat.
- **PWA:** mobile-first untuk tugas input, koneksi online untuk posting MVP; dilarang tampil sukses offline tanpa konfirmasi server.
- **Testing:** unit test fungsi scoring, aritmetika, costing, date handling; integration test posting atomik dan permissions; E2E alur produksi → distribusi → retur → setor → laporan.
- **Deployment:** staging dan production terpisah, migration versioned, seed demo terisolasi dari transaksi aktual, environment secrets server-side, backup terjadwal dan uji restore. Paket/version tepat dipilih saat implementasi.

## 13. Non-functional requirements

| ID | Kebutuhan |
|---|---|
| NFR-01 | UI responsif mulai lebar 360px; form operasional dapat digunakan tanpa scroll horizontal halaman. Tabel boleh punya scroll lokal atau card list. |
| NFR-02 | Bahasa Indonesia; locale id-ID, IDR, Asia/Jakarta; keyboard-friendly dan label yang jelas untuk input angka. |
| NFR-03 | Target p95 ≤2 detik untuk daftar/dashboard pada dataset uji 10.000 transaksi dan koneksi yang ditetapkan tim; aksi berat memperlihatkan progress. |
| NFR-04 | Otorisasi server + RLS, sesi dan secrets aman, bukti privat, pembatasan upload, validasi input, redaksi log sensitif, least privilege. |
| NFR-05 | Atomicity, idempotensi, saldo dapat dibangun ulang dari ledger, konsistensi stok, audit/reversal. Tidak mungkin duplicate post pada retry. |
| NFR-06 | Aksesibilitas: kontras WCAG AA sebagai target, status bukan warna saja, fokus keyboard, error terkait field, screen reader label. |
| NFR-07 | Backup rutin sesuai kemampuan platform; target usulan RPO 24 jam dan RTO 4 jam harus diuji. Ekspor data untuk portabilitas. |
| NFR-08 | Nominal tidak menggunakan floating point biner untuk posting; pembulatan Rupiah konsisten di total dan alokasi, residual tercatat. |
| NFR-09 | Setiap angka dashboard/laporan dapat ditelusuri ke data sumber; tidak menggunakan angka demo tetap di production. |

## 14. Acceptance criteria dan skenario uji

| ID | Skenario (Given / When / Then) |
|---|---|
| AC-01 | Given katalog sumber dan seluruh produk terjual, When hitung potensi, Then omzet Rp1.318.000; biaya contoh Rp877.500; surplus Rp440.500. |
| AC-02 | Given satu pembelian Rp100.000 untuk 5 unit penggunaan seragam, When pakai 1 unit, Then biaya pemakaian Rp20.000 dan nilai stok Rp80.000; kas keluar pembelian Rp100.000 hanya pada tanggal beli. |
| AC-03 | Given stok 100 unit, When distribusi 100, Then stok gudang turun 100 dan stok lokasi lapak naik 100; tidak ada omzet atau kas dari kirim. Kirim 101 ditolak. |
| AC-04 | Given contoh §6.1, When rekonsiliasi Selasa, Then penjualan tanggal Senin Rp187.000, kas Selasa Rp150.000, piutang Rp37.000, 12 retur layak, 3 rusak. |
| AC-05 | Given 100 kirim, 50 terjual, 20 retur, 30 tersisa, Then hanya 50 diakui; distribusi Partial. Input tambahan 31 unit berikutnya ditolak. |
| AC-06 | Given setoran sebelum tagihan Rp100.000, Then kas bertambah sekali dan saldo belum dialokasikan Rp100.000. Setelah tagihan Rp120.000, alokasi menghasilkan piutang Rp20.000 tanpa kas baru. |
| AC-07 | Given stok/kuantitas rusak, Then nilai lot dibebankan sebagai kerugian sekali; retur layak mempertahankan biaya lot. |
| AC-08 | Given perubahan harga master, Then penjualan/distribusi historis mempertahankan snapshot harga semula. |
| AC-09 | Given kas Rp1 juta dan transfer tabungan Rp300 ribu, Then kas operasional Rp700 ribu, tabungan Rp300 ribu, total kas Rp1 juta; tidak mengubah laba. |
| AC-10 | Given pocket virtual Rp300 ribu dari akun Rp1 juta, Then total kas tetap Rp1 juta, uang bebas Rp700 ribu; tidak muncul Rp1,3 juta. |
| AC-11 | Given bayar pokok utang Rp400 ribu dan bunga terutang Rp20 ribu yang telah diakui, Then kas turun Rp420 ribu, pokok turun Rp400 ribu, kewajiban bunga turun Rp20 ribu; tak ada pengakuan beban bunga kedua. |
| AC-12 | Given budget Rp700 ribu dan minimum Rp900 ribu, Then engine menandai defisit Rp200 ribu, tidak mengklaim semua kewajiban tertutup dan tidak posting pembayaran. |
| AC-13 | Given bobot 30/30/20/10/10 dan nilai 100/80/60/40/100, Then skor 80 dan Kritis. Wajib didahulukan sesuai tier; unknown memicu flag provisional. |
| AC-14 | Given request posting yang sama terkirim dua kali, Then satu transaksi dan satu perubahan stok/ledger; kegagalan parsial rollback. |
| AC-15 | Given periode locked, When Operator mencoba edit, Then ditolak. Owner dapat unlock dengan alasan dan jejak audit. |
| AC-16 | Given dua usaha berbeda, Then user usaha A tidak bisa baca/mutasi data usaha B termasuk melalui URL/API langsung. |
| AC-17 | Given laporan berisi pengiriman open atau HPP belum lengkap, Then label provisional dan drill-down tersedia; tidak diberi label laba final. |
| AC-18 | Given tabel dengan filter tanggal dan outlet, When ekspor, Then CSV memiliki baris yang sesuai filter, nominal numerik, kolom tanggal dan status. |
| AC-19 | Given viewport 360px, Then rekonsiliasi, input setoran dan transfer dapat diselesaikan tanpa scroll horizontal page. |
| AC-20 | Given rencana belanja direalisasi atau terhubung ke utang, Then forecast tidak mengurangi dana dua kali untuk kewajiban yang sama. |

## 15. Roadmap dan definisi selesai

1. **Fondasi:** setup project, auth, RLS, skema ledger, master produk/bahan/lapak, saldo dan data demo.
2. **Produksi & distribusi:** pembelian, stok, batch/costing, pengiriman, disposisi retur, penjualan.
3. **Settlement & finance:** tagihan, setoran parsial, laba, transaksi, tabungan dan rekonsiliasi.
4. **Utang & perencanaan:** daftar kewajiban, pembayaran, scoring, alokasi/proyeksi sederhana, rencana pengeluaran.
5. **Laporan & hardening:** dashboard, filter, CSV, audit, accessibility, mobile E2E, backup/restore, staging UAT.
6. **P1:** notifikasi, forecast lanjutan, PWA, BOM dan ekspor tambahan sesuai hasil UAT.

MVP selesai apabila semua P0 dan acceptance criterion yang berkaitan lulus, tidak ada bug kritis pada saldo/stok/otorisasi, data demo tidak bercampur data riil, dan Owner mampu menjalankan rutinitas pagi sampai laporan tanpa bantuan developer. Setiap increment harus menyertakan data nyata dari database/service atau mode demo yang jelas, bukan UI tombol palsu.

## 16. Asumsi dan pertanyaan untuk validasi

- Model utama diasumsikan konsinyasi. Konfirmasi apakah ada jual putus, penjualan langsung, ongkos/komisi lapak, dan harga setoran berbeda antar lapak.
- Validasi satuan, nama "T. Topping B", "Gilingan", "FC dll.", "T. Ayam", daftar produk, hasil normal per hari, masa layak produk, dan apakah produk retur boleh didistribusikan ulang.
- Validasi bahan yang habis per siklus vs beberapa hari, pemakaian aktual dan unit konversi, pembagian biaya antar produk, biaya tenaga kerja, listrik, transportasi, sewa, dan lain-lain.
- Konfirmasi jadwal tutup hari, tanggal pengakuan penjualan ketika lapak hanya melaporkan hasil keesokan pagi, dan cara menangani barang sisa beberapa hari.
- Kumpulkan daftar nyata lapak, harga/setoran, kas awal per akun, piutang awal, persediaan awal, tabungan awal/pos, utang per kreditur beserta ketentuan, dan biaya rutin. Jangan masukkan angka contoh sebagai data nyata.
- Bobot prioritas, klasifikasi risiko, horizon 7 hari, buffer dan aturan tabungan adalah usulan yang dapat dikonfigurasi; Owner menyetujui.
- Konfirmasi siapa yang menginput, mengoreksi dan menyetujui transaksi; siapa yang boleh melihat utang.
- Konfirmasi kebutuhan online/offline. MVP dirancang online agar konsistensi ledger terjaga.
- Laporan manajemen internal harus divalidasi dengan pemilik/pihak akuntansi yang berwenang sebelum dipakai sebagai laporan resmi.

## 17. Instruksi untuk developer / coding agent

Gunakan PRD ini sebagai sumber kebenaran pemodelan dan DESIGN.md sebagai sumber kebenaran UI. Mulai dari MVP dan bangun secara vertikal dari data hingga layar. Jangan menambah fitur yang mengubah scope tanpa persetujuan. Jangan menebak satuan, bunga, harga lawas, laba final, ataupun data sensitif. Tandai data demo/estimasi. Prioritaskan transaksi atomik, integritas finansial, keterlacakan, dan kemudahan rekonsiliasi pagi hari dibanding animasi atau dekorasi. Saat terjadi konflik UI vs logika finansial, integritas PRD menang; laporkan deviasi.
