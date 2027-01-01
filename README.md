# Azza Finance

Aplikasi operasional Azza Snack: produksi, distribusi, setoran/retur, kas, tabungan, tanggungan dan utang. Next.js, TypeScript, Tailwind CSS dan Supabase. Antarmuka Bahasa Indonesia, Rupiah bulat, tanggal usaha Asia/Jakarta.

## Mulai

Gunakan Node.js 24 atau lebih baru. Pada PowerShell gunakan `npm.cmd`.

1. Isi [`.env.local`](.env.local) memakai [template](.env.example). File ini diabaikan Git. Aplikasi hanya menggunakan Supabase.
2. Ikuti [panduan setup AzzaFinance](docs/SUPABASE_SETUP.md) untuk sepuluh migrasi, akun pemilik dan konfigurasi autentikasi.
3. Jalankan:

```powershell
npm.cmd ci
npm.cmd run db:check
npm.cmd run db:bootstrap
npm.cmd run db:owner-setup
npm.cmd run db:catalog-setup
npm.cmd run dev
```

Buka http://127.0.0.1:3000. `db:bootstrap` membuat usaha kosong untuk UUID pemilik di `.env.local`; perintah ini dapat diulang tanpa membuat usaha baru untuk pemilik yang sudah terdaftar. `db:owner-setup` menerapkan 17 tanggungan dan jadwal yang dikonfirmasi. `db:catalog-setup` menyimpan produk/harga, bahan/harga acuan, 21 lapak dan template produksi sesuai konfirmasi pemilik. Keduanya tidak membuat saldo awal, stok atau pembayaran. Setelah masuk, isi akun, saldo awal dan persediaan yang benar. Lihat [rincian katalog dan template](docs/BUKU_TOKO.md).

## Database

[supabase/migrations](supabase/migrations) adalah sumber migrasi. Untuk **proyek yang masih kosong**, [supabase/setup.sql](supabase/setup.sql) menggabungkan kesepuluh migrasi dalam satu transaksi untuk SQL Editor. Jangan jalankan bundle ini pada database yang sudah berisi tabel aplikasi. Perbarui bundle setelah perubahan migrasi dengan `npm.cmd run db:sql`.

Key server menggunakan `SUPABASE_SECRET_KEY`; `SUPABASE_SERVICE_ROLE_KEY` didukung untuk proyek lama. Keduanya tidak boleh memakai awalan `NEXT_PUBLIC_`. Mutasi melewati autentikasi, keanggotaan usaha, validasi domain, pemeriksaan revisi, dan RPC atomik. Saldo kas, stok, harga historis dan transaksi terposting memiliki pengaman database. Tidak ada login pintasan, SQLite atau seed transaksi fiktif.

Menu Rencana Dana telah dihapus. Migrasi ketujuh mengarsipkan rencana lama dan memblokir pembuatan baru; referensi historis tetap dipertahankan untuk audit.

Migrasi kedelapan menambahkan pesanan tambahan dan hari libur. Untuk database yang sudah berisi data dan memakai migrasi 1–7, jalankan hanya [migrasi 8](supabase/migrations/202612300008_orders_holidays.sql) sekali; lihat [alur pembaruan](docs/SUPABASE_SETUP.md#2-terapkan-database). Tanpa migrasi ini, fitur baru tidak boleh memposting data dan akan menunjukkan kebutuhan pembaruan. Migrasi tidak membuat pesanan, libur atau transaksi contoh.

## Alur kerja

Pemilik dapat membuka **Transaksi → Ubah kategori** untuk mengoreksi pengeluaran kas manual antara Penarikan pemilik dan Biaya operasional. Koreksi menyimpan riwayat sebelum/sesudah dengan alasan, tanpa membuat kas masuk/keluar baru atau mengubah ledger lama. Laporan memakai kategori efektif pada tanggal transaksi asal. Transaksi yang sudah dibalik, terkait realisasi rencana, atau berada dalam periode terkunci tidak dapat dikoreksi melalui alur ini. Penyimpanan memakai metadata operasi yang sudah ada, tanpa migrasi SQL tambahan.

Dashboard pemilik dan **Laporan → Harian** memakai hari pengiriman: omzet berasal dari barang yang terkonfirmasi terjual, setoran ditelusuri melalui alokasi tagihan ke pengiriman asal, dan **laba harian = omzet − seluruh belanja bahan hari sebelumnya − biaya operasional tercatat pada hari kiriman**. Setoran kiriman tanggal 5 yang diterima tanggal 10 tetap menambah setoran terkait tanggal 5; kas tetap masuk tanggal 10. Pembayaran yang membayar beberapa hari kiriman dibagi sesuai alokasinya, tanpa menggandakan omzet. Rincian setoran dan CSV menampilkan kedua tanggal.

Pilih **Pengeluaran harian** untuk melihat belanja yang dicatat, uang keluar bahan, pembayaran utang, serta kas masuk/keluar pada tanggal sebenarnya. Pembelian kredit menjadi biaya bahan untuk kiriman besok, sedangkan pelunasannya masuk kas keluar pada tanggal pembayaran dan tidak menjadi biaya bahan kedua. Cicilan dan potongan Mama Titik tidak mengurangi laba lagi; upah Emy yang tercatat sebagai biaya operasi dihitung sekali. Pembayaran tanggungan lain yang belum dinyatakan sebagai biaya operasi membuat laba tetap sementara.

Saldo/stok awal tidak dianggap belanja atau penghasilan. Kiriman tanpa catatan belanja bahan pada hari sebelumnya menampilkan **Belum lengkap**, bukan laba dengan biaya Rp0. Untuk awal pencatatan tanggal 31 Desember, biaya yang digunakan adalah pembelian tanggal 30 Desember jika memang tercatat; catatan stok pembukaan tanggal 30 tidak diubah menjadi pembelian atau pengeluaran baru. Hari tanpa penjualan memakai omzet nol, dan pengiriman yang belum selesai direkonsiliasi membuat laba sementara. Model ini tidak membagi biaya per produk atau mengubah tanggal transaksi lama. Perubahan laporan tidak memerlukan migrasi database.

Laporan **Penjualan** menampilkan jumlah terjual, **harga setoran per unit yang tersimpan pada transaksi**, omzet, dan sisa piutang, tanpa kolom HPP atau status kelengkapan biaya. Perubahan harga katalog tidak mengubah transaksi lama. Harga jual lapak ke pelanggan tidak perlu dicatat; harga setoran tidak dijadikan biaya produksi. Rincian penjualan dan CSV memakai harga historis yang sama.

Pemilik dapat membuka **Laporan → Tanggungan**, memilih **Pembayaran tanggungan** atau **Jadwal tanggungan**, mengatur tanggal, mencari nama/status/sumber dana, dan mengekspor CSV sesuai pilihan. Pembayaran memakai tanggal bayar, dengan tanggal kewajiban terpisah sehingga tunggakan tetap terlihat. Tunai dan potongan setoran dipisahkan; Mama Titik dan pembayaran yang terhubung ke utang tidak dihitung dua kali. Jadwal mengikuti ketetapan saat ini dan snapshot kewajiban yang tersimpan; jumlah terbayar/sisa dihitung sampai akhir periode, tanpa memakai pembayaran sesudahnya. Hari tidak masuk dan tanggungan yang ditiadakan saat libur tetap terlihat dengan nominal nol. BELANJA di atas anggaran tercatat penuh tanpa membuat sisa negatif. Fitur ini membaca catatan yang sudah ada dan tidak memerlukan migrasi database.

Menu **Tabungan** menampilkan semua akun beserta jenis dan saldonya, dengan **Rincian**, **Ubah**, serta **Hapus**. Mengubah nama, jenis, atau perlindungan tidak mengubah saldo dan tidak mengulangi saldo pembukaan. Akun bernama “TABUNGAN” tetap harus berjenis Tabungan agar seluruh saldonya masuk total tabungan. Gunakan **Transfer uang** untuk memindahkan dana; total uang usaha tetap. Penghapusan akun hanya diizinkan saat saldo Rp0 dan tidak ada pos aktif yang terkait. Akun disembunyikan dari pilihan transaksi, sementara riwayat tetap tersimpan dan akun dapat dipulihkan. Menghapus pos tabungan melepas alokasinya, tanpa mengeluarkan uang dari akun sumber. Pengelolaan ini khusus pemilik, tersimpan melalui RPC dan metadata JSON yang sudah ada, tanpa migrasi SQL tambahan.

Pengiriman, penjualan langsung, dan edit pengiriman memilih **Produk** dengan total stok siap gabungan. Server membagi jumlah ke sumber stok secara atomik: retur yang tersedia terlebih dahulu, lalu stok lain menurut batas layak. Catatan lot, biaya, retur yang terpakai, dan pergerakan tetap terpisah untuk penelusuran. Draf lama berisi lot digabung per produk dan harga tanpa mengubah jumlah atau harga kesepakatan.

Khusus **BELANJA**, nominal harian adalah anggaran. Pembayaran aktual boleh melebihi anggaran (Rp66.000 terhadap anggaran Rp50.000), kas keluar dicatat penuh, status menjadi Terbayar, dan anggaran hari berikutnya tetap. Gunakan **Tambah belanja** untuk pengeluaran tambahan pada hari yang sudah terbayar. Cicilan, arisan, upah Emy, dan potongan Mama Titik tetap mengikuti batas semula. Database lama perlu [migrasi 10](supabase/migrations/202612310010_actual_belanja.sql) setelah migrasi 9; migrasi ini tidak mengubah transaksi lama.

Pemilik dapat **Ubah pengiriman** untuk memperbaiki barang, jumlah, harga, atau catatan sebelum pengiriman direkonsiliasi. Stok isian lama dikembalikan lalu isian baru diambil secara atomik; tanggal dan lapak tetap. Riwayat menyimpan rincian sebelum/sesudah, alasan, dan pergerakan penyesuaian. Setelah ada rekonsiliasi, perubahan diblokir agar penjualan, retur, dan setoran tetap konsisten. Database lama perlu [migrasi 9](supabase/migrations/202612310009_delivery_corrections.sql) sekali untuk penyimpanan koreksi. Pengiriman retur lama tanpa rincian pemakaian yang memadai harus diperiksa sebelum koreksi.

Tanggungan yang dibayar penuh menampilkan **Terbayar** untuk tanggal tinjauan, pembayaran sebagian menampilkan **Terbayar sebagian**, dan tunggakan sebelumnya tetap dapat dibayar melalui **Bayar tunggakan**. Libur, tidak masuk, dan belum jatuh tempo memiliki keterangan sendiri; pembayaran per tanggal tidak berarti seluruh utang lunas.

Panduan langkah awal tersedia di aplikasi melalui **Panduan penggunaan** atau `/guide`. Pada HP, gunakan ikon tanda tanya di bagian atas. Panduan menjelaskan persiapan saldo, belanja bahan per tanggal, hasil produksi dan stok produk jadi, distribusi, retur/setoran, tanggungan dan pemeriksaan harian, dengan tautan ke menu terkait. Bagian khusus pemilik menyesuaikan peran pengguna.

- Bahan → pilih tanggal → jumlah dan biaya pembelian aktual → Cek ulang → Simpan. Tidak ada sisa atau akumulasi persediaan bahan antarhari; template langsung mengisi rencana belanja.
- Retur layak → isi jumlah saja → otomatis menjadi stok siap untuk hari setelah tanggal penjualan. Jika laporan kemarin dicatat pagi ini, retur tersedia hari ini. Barang tidak layak dicatat sebagai rusak. Produksi → target stok siap per produk → sistem menghitung jumlah baru setelah dikurangi retur dan stok layak lain. Isian target tetap 300, dengan rincian retur 4 + produksi baru 296 = stok siap 300. Tidak perlu mengisi pemakaian bahan atau membagi biaya per produk.
- Distribusi → **Pesanan → Tambah pesanan** untuk lapak atau pelanggan langsung. Pilih **Serahkan pesanan** saat seluruh barang siap; jumlah lengkap langsung tercatat terjual tanpa alur sisa/retur konsinyasi. Pembayaran penuh otomatis terisi dan akun penerima mengutamakan DANA SETORAN. Setelah disimpan, uang masuk ke akun tersebut dan melunasi tagihan pesanannya sendiri. Nominal tetap dapat disesuaikan bila uang aktual berbeda; kekurangannya menjadi piutang. Kolom penyerahan dan pembayaran ditampilkan terpisah. Pesanan lama yang barangnya selesai tetapi pembayarannya belum tercatat memiliki tombol **Catat pembayaran**, tanpa mengulangi penjualan atau pengurangan stok. Pesanan yang baru dibuat belum mengubah stok atau kas. Perubahan ini tidak memerlukan migrasi tambahan.
- Buku toko/setoran → jumlah terjual, retur layak, kerusakan dan sisa → kas diterima dan piutang.
- Tanggungan → **Bayar → nominal/tanggal/sumber dana → Cek ulang → Simpan**. Pembayaran dan catatan utang terkait memakai satu transaksi kas.
- Tanggungan → **Tandai libur** → rentang tanggal → centang tanggungan yang ditiadakan. Pilihan lain tetap berjalan. Tidak mengurangi saldo utang, membatalkan pembayaran lama atau menggeser jatuh tempo secara otomatis.
- Laporan → periode, sumber transaksi dan ekspor CSV. Laba tetap sementara bila rekonsiliasi, biaya atau rincian kewajiban belum lengkap.

Lihat [buku toko](docs/BUKU_TOKO.md), [tanggungan](docs/TANGGUNGAN_RUTIN.md) dan [status implementasi](STATUS.md) untuk batas kemampuan yang masih perlu diselesaikan sebelum penggunaan produksi penuh.

Jumlah bahan yang ditampilkan berasal dari pembelian pada tanggal terpilih. Tanggal tanpa pembelian menampilkan 0, sedangkan riwayat sebelumnya tetap tersimpan. Tampilan hari ini memuat ulang saat pergantian hari; pilihan tanggal historis tetap. Catatan persediaan lama tersedia dalam arsip dan tidak dihapus. Belanja baru tidak mengubah saldo persediaan lama atau membuat pergerakan stok bahan.

Produksi berdasarkan jumlah tetap mendukung penjualan, retur dan setoran. Stok produk jadi tetap dilacak untuk pengiriman. Dashboard tidak menampilkan biaya per produk; laporan harian memakai formula belanja hari sebelumnya di atas, tanpa menganggap HPP yang belum dirinci sebagai Rp0. Belanja dan dampak kas/utang tersimpan atomik melalui Supabase yang sudah ada; tidak perlu migrasi tambahan untuk metadata JSON opsional ini.

Retur baru memakai aturan `next_day`: semua jumlah retur dinyatakan layak dan otomatis dialokasikan untuk hari setelah tanggal penjualan (atau tanggal pencatatan jika laporan terlambat). Pengguna tidak perlu memilih tanggal retur; sistem membatasi ketersediaannya pada hari pemakaian tersebut, tanpa memperpanjang seluruh stok produksi lama. Catatan retur lama dengan tenggat manual tetap dipertahankan. Target produksi menghitung seluruh stok layak yang masih ada; retur baru berkurang saat benar-benar dikirim/dijual dan tidak dicatat sebagai produksi baru. Riwayat produksi menyimpan target, retur, stok lain dan jumlah baru. Draf produksi lama tetap memakai jumlah produksi aktual dengan keterangan pada formulir; draf retur yang dilanjutkan mengikuti aturan baru. Perubahan retur/target ini memakai metadata JSON dan RPC yang sudah ada, tanpa migrasi SQL tambahan.

Retur dari versi lama dapat memiliki jumlah fisik tetapi belum memiliki rincian stok retur. Pemilik dapat memakai **Pulihkan retur lama** pada lot yang memenuhi syarat. Pemulihan memeriksa laporan asal, bukti pergerakan masuk, saldo fisik, hari pemakaian, dan penguncian periode; pemulihan diblokir jika stok pernah keluar lagi sehingga sisanya tidak dapat dipastikan. Hanya metadata retur yang ditambahkan, dengan riwayat audit dan tautan laporan asal; jumlah, biaya, pergerakan, penjualan, dan setoran tetap. Tidak perlu migrasi SQL tambahan atau mencatat produksi/retur ulang.

Utilitas pemilik `npm.cmd run db:recover-returns -- --lot=UUID_LOT` menampilkan pratinjau untuk lot tertentu. Tambahkan `--apply` untuk menyimpan hasil setelah ditinjau. Utilitas memakai validasi domain dan RPC yang sama, memeriksa bahwa transaksi lain tetap, serta memverifikasi hasil simpan. UUID lot boleh diberikan beberapa kali dengan `--lot=...`; tidak ada pemulihan seluruh database secara otomatis.

## Pemeriksaan

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

Unit/integrasi menggunakan data uji sementara dan PostgreSQL tertanam; tidak mengubah database Supabase asli. Pengujian browser memeriksa halaman masuk, akses anonim dan penolakan login pintasan. Pengujian menu setelah autentikasi memerlukan `AZZA_E2E_EMAIL`/`AZZA_E2E_PASSWORD` untuk akun pengujian Supabase dan hanya membaca halaman. Alur transaksi pada Supabase hosted perlu divalidasi setelah konfigurasi tersedia.

Pengujian editor tanggungan memakai komponen produksi dan mesin domain di memori, tanpa autentikasi pintasan atau penulisan Supabase. Untuk menjalankannya tanpa server Next.js, set `AZZA_UI_ONLY=true`, lalu jalankan `npm.cmd run test:e2e -- rule-editor.spec.ts`.

Untuk produksi, jalankan build lalu `npm.cmd start`; atur URL publik dan redirect Auth sesuai domain aplikasi. Jangan menganggap aplikasi sudah terhubung hanya karena halaman login tampil.
