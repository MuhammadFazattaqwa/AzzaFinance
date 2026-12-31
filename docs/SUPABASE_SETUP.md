# Setup Supabase — AzzaFinance

Panduan berikut untuk pemasangan baru. Pada workspace pemilik, koneksi Supabase dan impor master data sudah diverifikasi. Jangan menimpa `.env.local` yang sudah berfungsi atau menjalankan ulang bundle SQL proyek baru pada database yang sudah terisi.

## 1. Isi `.env.local`

File sudah disiapkan di root proyek. Ambil nilai dari dashboard proyek **AzzaFinance**, Settings → API Keys:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_ISI_KEY_ANDA
SUPABASE_SECRET_KEY=sb_secret_ISI_KEY_SERVER_ANDA
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
SUPABASE_OWNER_USER_ID=
```

`PROJECT_REF` adalah ID dalam URL proyek, bukan nama tampilan AzzaFinance. Untuk proyek yang masih menggunakan key lama, isi key server melalui `SUPABASE_SERVICE_ROLE_KEY` dan kosongkan `SUPABASE_SECRET_KEY`. Secret key hanya dibaca server; jangan disimpan dalam kode, dibagikan lewat chat, atau diberi awalan `NEXT_PUBLIC_`. Lihat [panduan API keys Supabase](https://supabase.com/docs/guides/getting-started/api-keys).

## 2. Terapkan database

Pilih satu jalur.

**Proyek baru yang belum memiliki tabel aplikasi:** buka SQL Editor Supabase, salin seluruh [supabase/setup.sql](../supabase/setup.sql), lalu Run. Bundle berisi sepuluh migrasi dalam satu transaksi: foundation/RLS, bucket privat, bootstrap pemilik, tanggungan, jadwal, hubungan utang, penghapusan fitur rencana dana, pesanan/hari libur, koreksi pengiriman, dan belanja aktual. Tidak ada seed transaksi.

**Pembaruan BELANJA aktual (database sudah memakai migrasi 1–9):** salin seluruh [202612310010_actual_belanja.sql](../supabase/migrations/202612310010_actual_belanja.sql) ke query baru SQL Editor, lalu **Run sekali**. Migrasi mengizinkan pembayaran di atas anggaran hanya untuk BELANJA, mempertahankan batas pembayaran lain dan validasi kas, serta tidak mengubah transaksi atau anggaran lama. Jalankan `npm.cmd run db:check`, lalu deploy kode terbaru. Penggabungan pilihan stok per produk tidak memerlukan migrasi tambahan. Jangan jalankan `setup.sql` pada database lama.

**Pembaruan untuk fitur Ubah pengiriman:** pada database yang sudah memakai migrasi 1–8, salin seluruh [202612310009_delivery_corrections.sql](../supabase/migrations/202612310009_delivery_corrections.sql) ke query baru SQL Editor, lalu **Run sekali**. Migrasi ini memperbarui RPC tanpa mengubah pengiriman, stok, pembayaran, atau saldo saat pemasangan. Data asli hanya berubah ketika pemilik menyimpan koreksi melalui aplikasi. Jalankan `npm.cmd run db:check`, lalu deploy kode terbaru. Jangan menjalankan `setup.sql` pada database lama. Jika masih memakai migrasi 1–7, terapkan migrasi 8 terlebih dahulu untuk pesanan/libur, lalu migrasi 9.

**Pembaruan database AzzaFinance yang sudah memakai migrasi 1–7:** buka SQL Editor proyek yang sama, buat query baru, salin seluruh isi [202612300008_orders_holidays.sql](../supabase/migrations/202612300008_orders_holidays.sql), lalu **Run sekali**. Jangan jalankan `setup.sql` pada database yang sudah terisi. Migrasi 8 menambah tabel pesanan/libur dan memperluas RPC yang ada dalam satu transaksi, tanpa mengubah saldo, stok, pembayaran atau jadwal lama. Setelah berhasil, jalankan `npm.cmd run db:check`, lalu deploy kode aplikasi terbaru. Jika menggunakan CLI, terapkan migrasi melalui riwayat CLI seperti di bawah agar tidak tercatat dua kali. API key aplikasi tidak memberikan akses menjalankan DDL; untuk pemasangan otomatis diperlukan koneksi SQL atau akses migrasi Supabase yang sesuai.

**Proyek dengan riwayat migrasi CLI:** jalankan dari root proyek:

```powershell
npx supabase login
npx supabase link --project-ref PROJECT_REF_ANDA
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

CLI dapat meminta password database. Jangan menganggap secret key aplikasi sebagai password database. Untuk database yang sudah memiliki tabel aplikasi tetapi belum memiliki riwayat CLI, selaraskan riwayat terlebih dahulu; jangan menjalankan bundle proyek baru atau menghapus tabel lama. Jika memakai SQL Editor, perpindahan ke CLI di kemudian hari juga memerlukan penyelarasan riwayat. Lihat [panduan migrasi Supabase](https://supabase.com/docs/guides/deployment/database-migrations).

## 3. Buat akun pemilik

Di Authentication → Users, buat pengguna pemilik dengan email dan password Anda, lalu salin UUID-nya ke `SUPABASE_OWNER_USER_ID`. Jangan menggunakan akun publik bersama. Di Authentication → URL Configuration, isi:

- Site URL: `http://127.0.0.1:3000`
- Redirect URLs: `http://127.0.0.1:3000/auth/callback` dan `http://127.0.0.1:3000/reset-password`

Untuk hosting, ganti dengan domain aplikasi. Konfigurasikan pengiriman email sebelum menggunakan pemulihan password.

## 4. Periksa dan siapkan usaha

```powershell
npm.cmd run db:check
npm.cmd run db:bootstrap
npm.cmd run db:owner-setup
npm.cmd run db:catalog-setup
```

`db:check` memeriksa koneksi/tabel dan, jika usaha sudah memiliki pemilik, kesiapan RPC ubah pengiriman dan BELANJA aktual tanpa mengubah data. `db:bootstrap` menautkan pemilik ke usaha kosong. `db:owner-setup` menyimpan 17 nominal tanggungan, jadwal terkonfirmasi dan 14 hubungan utang. `db:catalog-setup` menyimpan empat produk/harga, sembilan bahan/harga acuan, 21 lapak dan template produksi yang dikonfirmasi pemilik. Pengulangan perintah tidak menggandakan posting. Tidak ada pembayaran, saldo awal, stok atau pinjaman contoh yang dimasukkan. Saldo utang yang belum diberikan tetap **Belum diisi**.

## 5. Jalankan aplikasi

```powershell
npm.cmd run dev
```

Masuk memakai akun pemilik tadi. Isi akun/saldo awal, produk, bahan dan stok sesuai data yang benar. Operator hanya ditambahkan lewat Supabase oleh pemilik/administrator: buat Auth user, lalu keanggotaan `memberships` pada usaha yang sama dengan peran `operator`.

## Catatan lokal yang perlu diperiksa

Sebelum penghapusan database lokal, 17 ketetapan dan dua pembayaran manual dipisahkan ke `supabase/review/local-owner-records.json`. Berkas ini diabaikan Git dan **tidak diimpor otomatis**. Catatan memakai referensi akun lokal; periksa apakah pembayaran itu benar-benar transaksi usaha dan petakan akun asli sebelum memindahkannya. Saldo/stok/transaksi fiktif dari lingkungan lama tidak ikut disalin.
