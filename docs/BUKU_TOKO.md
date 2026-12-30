# Buku toko dan contoh produksi

Penyesuaian berdasarkan dua foto dan konfirmasi pengguna:

- Notasi `50−1` berarti **50 barang dikirim, 1 barang retur**.
- Kolom uang **Kembali dihilangkan**, karena tidak digunakan.
- Produk, harga jual, bahan/pos biaya, dan template jumlah produksi dimasukkan sebagai master data atas permintaan pemilik; tidak dimasukkan sebagai transaksi usaha riil.
- Daftar 21 nama lapak sudah dikoreksi pemilik. Produk keempat dikonfirmasi sebagai **Tahu Topping Biji**, harga Rp1.800. Produk Martabak pada buku tidak otomatis diasumsikan sama dengan produk ini.

## Master data dan template pemilik

**Alur terbaru sesuai permintaan pemilik:** bahan baku menjadi catatan belanja per tanggal. Gunakan **Catat pembelian** atau **Pembelian dari template**, isi tanggal, bahan, jumlah dibeli dan total biaya. Tidak perlu memasukkan stok awal atau sisa bahan. Pembayaran tunai mengurangi akun yang dipilih; pembelian kredit membuat utang. Jumlah pada tanggal lain mulai dari 0 jika belum ada pembelian; riwayat sebelumnya tetap dapat dipilih melalui Tanggal belanja → Tampilkan. Beberapa pembelian dalam satu tanggal dijumlahkan hanya pada tanggal itu. **Tambah produksi** tetap mencatat jumlah produk siap kirim dan stok produk jadi tetap dilacak.

Alur belanja per tanggal menggantikan perhitungan sisa bahan pada versi sebelumnya. Pembelian baru tidak menambah atau mengosongkan persediaan lama, tidak membuat pergerakan stok bahan, dan tidak membagi biaya ke produk. Omzet tetap berdasarkan penjualan terkonfirmasi; kas mengikuti pembayaran sebenarnya. Riwayat lama dengan biaya terinci tetap dipertahankan sebagai arsip. Laporan menampilkan belanja bahan dan kas aktual tanpa menganggap HPP yang tidak dirinci sebagai nol atau laba pasti.

Perintah `npm.cmd run db:catalog-setup` menyimpan empat produk, sembilan bahan/pos biaya dengan harga acuan, 21 lapak, dan **Template produksi Azza Snack**. Jalankan setelah konfigurasi Supabase, bootstrap usaha, dan setup tanggungan. Opsi `-- --dry-run` memvalidasi rencana tanpa menyimpan. Perintah bisa diulang untuk melanjutkan impor terputus; penanda operasi mencegah duplikasi dan menjaga perubahan pemilik setelah impor.

| Produk | Jumlah dalam template | Harga jual per unit |
|---|---:|---:|
| Tahu Bakso | 300 | Rp2.200 |
| Tahu Topping | 14 | Rp11.000 |
| Tahu Cabai | 80 | Rp4.500 |
| Tahu Topping Biji | 80 | Rp1.800 |

Bahan/pos biaya mengikuti tabel: Tahu Putih, Tahu Pong, Plastik + saus, Minyak, LPG, Gilingan, FC dll., T. Ayam, dan Cabai. Harga acuan di menu **Bahan** adalah patokan perhitungan, terpisah dari biaya rata-rata persediaan berdasarkan pembelian aktual. Stok dan nilai persediaan awal tetap nol. Satuan sementara `unit` mengikuti tabel yang tidak mencantumkan kg/liter/kemasan. Gunakan **Ubah** untuk menetapkan satuan sebenarnya sebelum mencatat persediaan atau pemakaian; satuan bahan yang sudah dipakai tidak dapat diganti.

Lapak sesuai urutan konfirmasi: SUWARNO, PAK AS AD, PAK SALIM, MAMAT, PAK FAIZIN, MBAK TRI, MAS ARIP, MBAK NUR, DIVA, LUTFI, PAK TRIS, WAFA, MBAK SAROH, MAMA TITIK, MBAK IDA, MAS TOLE, PAK AMIK, ABA DEDEN, PAK LUGIK, MBAK SANAH, SHELY. MAMA TITIK memakai identitas catatan yang sudah ada agar hubungan potongan setoran tetap utuh.

## Produk belum muncul saat membuat pengiriman

Pilihan **Produk & lot** mengambil stok produk jadi yang masih tersedia dan belum melewati batas layak jual pada tanggal pengiriman. Katalog produk dan template perhitungan saja belum membuat stok.

- Untuk produksi baru, catat retur layak lebih dulu. Buka **Produksi → Tambah produksi**, isi produk, **Target stok siap** dan batas layak jual produksi baru. Jumlah baru dihitung setelah dikurangi retur/stok lain yang masih layak, lalu tersimpan sebagai lot dan dapat dikirim. Bahan dan pembeliannya dicatat terpisah.
- Untuk barang jadi yang memang sudah tersedia saat mulai memakai aplikasi, pemilik dapat membuka **Produksi → Stok awal produk**. Masukkan jumlah aktual, nilai biaya stok (bukan harga jual), batas layak jual, dan dasar pencatatan. Jangan mencatat barang yang sama melalui stok awal dan produksi sekaligus.
- Setelah tersimpan, buka kembali **Distribusi → Buat pengiriman**, lalu pilih produk/lot dan jumlah kirim. Pengiriman hanya memindahkan stok; omzet dan setoran dicatat pada alur rekonsiliasi berikutnya.

Jika tidak ada stok yang memenuhi syarat, formulir menampilkan alasan dan tautan menuju Produksi. Konfirmasi pengiriman dinonaktifkan sampai stok tersedia; stok dan biaya tidak diisi otomatis dari template.

Jika jumlah kirim melebihi stok siap, formulir menampilkan nama produk, total diminta, stok tersedia dan kekurangannya pada baris terkait. Contoh: Tahu Cabai diminta 12, stok siap 10 → kurangi jumlah menjadi maksimal 10, atau catat hasil produksi tambahan yang memang sudah dibuat lalu buka kembali pengiriman. Lot yang sama pada beberapa baris dihitung bersama. Pesan gagal dari server otomatis ditampilkan dan difokuskan, termasuk jika stok berubah selama formulir terbuka; isian tidak dihapus.

### Memperbaiki nama satuan produk

Di **Produk → Ubah**, satuan lama yang keliru berupa angka **1** dapat diperbaiki menjadi nama satuan seperti **Biji**. Koreksi label setara, misalnya `pcs` menjadi `Biji`, serta kapitalisasi juga diperbolehkan. Jumlah stok, pengiriman, harga transaksi lama dan kas tidak dikonversi; audit menyimpan nama satuan sebelum dan sesudahnya. Satuan produk baru wajib menggunakan nama. Perubahan isi satuan seperti Biji menjadi Paket tetap memerlukan produk baru agar jumlah historis tidak berubah makna.

## Arsip persediaan bahan sebelumnya

Catatan pembukaan, pembelian dengan persediaan, pemakaian dan koreksi yang tersimpan sebelum perubahan alur tetap utuh. Di halaman bahan, buka **Arsip persediaan bahan sebelumnya** untuk melihat tanggal, bahan, jumlah, nilai dan sumbernya. Arsip tidak menjadi jumlah belanja hari ini.

Alur pembukaan/pemulihan stok bahan tidak ditawarkan untuk belanja baru. Logika lama tetap dipertahankan untuk kompatibilitas dan pemeriksaan riwayat; periode yang dikunci, stok yang sudah dipakai dan catatan keuangan terkait tetap terlindungi.

Tidak ada migrasi yang menghapus atau menolkan saldo lama. Metadata belanja harian menggunakan penyimpanan dan RPC yang sudah ada. Pembelian baru menyimpan riwayat tanggal, jumlah, nilai, kas atau utang tanpa menyentuh saldo persediaan lama.


## Kalkulator produksi

Menu Produksi → **Kalkulator & contoh produksi**, atau `/production/calculator`.

Template tersimpan terbaru langsung dibuka saat masuk kalkulator. Jumlah dan harga dapat diubah, disimpan, lalu dibuka kembali. Server memvalidasi isian dan menghitung ulang ringkasannya. Template tidak memposting produksi, mengurangi stok, menambah omzet aktual, atau menggerakkan kas.

### Pembelian harian dari template

Di **Bahan baku**, pilih **Pembelian dari template**. Sistem memakai template tersimpan terbaru yang valid; jika ada beberapa, pilih melalui daftar template. Jika belum ada, **Siapkan template harian** membuka kalkulator. Dari kalkulator, tombol **Gunakan untuk pembelian** memakai angka yang sedang ditampilkan, termasuk perubahan yang belum disimpan.

Jika nama bahan belum ada di master, tombol terlebih dahulu membuka **Daftarkan bahan dari template**. Periksa nama, satuan stok, dan harga acuan; satuan awal `unit` dapat disesuaikan sebelum transaksi. Pilih **Cek ulang → Simpan → Selesai**, lalu buka lagi **Pembelian dari template**. Pendaftaran menyimpan semua bahan baru dalam satu transaksi tanpa menambah stok atau menggerakkan kas, serta mempertahankan ID/satuan/harga bahan yang sudah ada. Daftar yang kosong tidak lagi diarahkan ke formulir pembelian dengan pilihan bahan kosong.

Formulir terisi daftar bahan, **Jumlah dibeli** dan biaya untuk satu siklus. Sesuaikan dengan transaksi aktual hari tersebut; jumlah tidak dikurangi sisa bahan atau ditambah jumlah kemarin. Pengali bulanan dan jumlah bahan terpakai pada simulasi tidak menjadi pembelian tambahan. Jika formulir dibuka dari tanggal terpilih di menu bahan, tanggal itu dibawa ke pembelian. Jumlah dan biaya tetap dapat diedit sebelum disimpan.

Jika tidak membeli suatu bahan, isi jumlah dan biaya 0 atau hapus baris. Harus ada minimal satu bahan yang dibeli untuk menyimpan transaksi. Jumlah 0 dengan biaya positif ditolak. Isian pemasok tetap dihapus sesuai permintaan pemilik. Isi tanggal dan akun pembayaran atau status kredit, lalu **Cek ulang → Simpan**.

Contoh: tanggal 31 membeli 140, tanggal 1 belum membeli → jumlah tanggal 1 adalah 0. Setelah membeli 10 pada tanggal 1, jumlah hari itu menjadi 10; tanggal 31 tetap 140. Tidak ada penghapusan atau reset saldo database setiap malam. Tampilan hari ini diperbarui saat pergantian hari, sementara pilihan tanggal historis dipertahankan. Pembelian, kas atau utang disimpan dalam satu transaksi; kegagalan pembayaran membatalkan semuanya. Template tidak diubah dan pembelian bahan tidak menambah stok produk jadi.

| Angka contoh | Nilai |
|---|---:|
| Potensi omzet semua hasil produksi | Rp1.318.000 |
| Pembelian bahan contoh | Rp877.500 |
| Biaya bahan jika seluruh contoh dipakai dalam satu siklus | Rp877.500 |
| Surplus jika seluruh hasil terjual dan tidak ada biaya tambahan | Rp440.500 |
| Simulasi 30 siklus dengan hasil dan biaya identik | Rp13.215.000 |

Jumlah siklus dapat diubah. Angka bulanan merupakan simulasi bersyarat, bukan hasil aktual atau jaminan penjualan. Jika asumsi seluruh hasil terjual dinonaktifkan, surplus tidak ditampilkan sebagai angka pasti.

Pembelian bahan dan bahan terpakai dipisahkan: misalnya kemasan dibeli 5 unit penggunaan dengan harga Rp20.000 per unit, lalu dipakai 1 unit. Total pembelian Rp100.000, biaya terpakai Rp20.000, dan nilai bahan tersisa Rp80.000. Satuan pada kalkulator mengikuti isian pengguna; tidak ada konversi unit atau alokasi biaya antar-SKU yang ditebak.

## Buku toko harian

Buka **Buku toko harian** di navigasi atau `/daily-book`.

1. Pilih **Tanggal kirim barang** dan **Tanggal uang diterima**. Kedua tanggal boleh berbeda, misalnya kirim Senin dan setoran Selasa pagi.
2. Setiap toko menampilkan jenis barang beserta jumlah kirim, terjual, retur, rusak dan sisa yang masih di toko. Jumlah per SKU/satuan disajikan terpisah.
3. Nilai terjual menggunakan harga snapshot pengiriman dan laporan penjualan yang telah dikonfirmasi. Pengiriman yang belum selesai tidak dianggap seluruhnya terjual.
4. Uang setoran memakai receipt pada tanggal kas terpilih dan dihitung **sekali per toko**, meskipun satu toko menerima beberapa pengiriman atau produk.
5. Piutang kiriman ini adalah tagihan sah atas pengiriman yang dipilih dikurangi alokasi pembayaran sampai saat ini. Setoran dapat membayar tagihan lama atau belum dialokasikan, sehingga selisih omzet dan setoran tidak otomatis menjadi piutang baru.
6. Filter nama/toko juga berlaku pada CSV. Tampilan HP memakai kartu toko; desktop memakai matriks jenis barang dan setoran.

Nilai Rupiah di setiap jenis barang adalah **nilai penjualan terkonfirmasi jenis tersebut**, bukan pembagian setoran tunai. Uang setoran yang diterima sekaligus dari satu toko tetap dicatat pada tingkat toko; tidak dibagi secara arbitrer ke berbagai produk.

**Alokasikan setoran** berarti menghubungkan uang yang sudah diterima dengan tagihan lapak, bukan memotong kas atau membayar tanggungan. Pada formulir setoran baru, akun **DANA SETORAN** terpilih secara bawaan jika tersedia; pengguna tetap dapat memeriksa/mengganti akun sebelum menyimpan. Uang otomatis dialokasikan ke tagihan lapak dari tanggal paling lama. Tagihan lapak lain tidak ikut terbayar dan kas tidak berkurang untuk alokasi. Kelebihan uang tetap tersedia untuk tagihan berikutnya. Tombol alokasi manual tetap tersedia untuk catatan lama yang belum terhubung.

Khusus Mama Titik, formulir setoran baru memakai **Setoran sebelum potongan**. Potongan harian Rp50.000 otomatis terisi sesuai jadwal yang aktif dan sisa tanggungan tanggal uang diterima. Contoh Rp223.500 sebelum potongan menghasilkan kas Rp173.500; buku toko mencatat kas neto dan potongan nonkas secara terpisah. Jangan memasukkan Rp173.500 lagi ke kolom sebelum potongan. Potongan yang sudah dibayar hari itu tidak diulang. Draf lama tetap memakai nominal neto dengan penjelasan pada formulir. Untuk kesalahan setoran lama, lihat alur **Terapkan potongan** di [panduan tanggungan](TANGGUNGAN_RUTIN.md#kas-harian-dan-potongan-mama-titik).

## Pesanan tambahan

Buka **Distribusi → Pesanan → Tambah pesanan**. Pilih **Lapak / toko** atau **Pelanggan langsung**, isi pemesan, tanggal pesanan, rencana kirim, produk, jumlah dan harga yang disepakati. Rencana kirim boleh di masa depan. Catatan ini belum menjadi omzet, kas masuk atau pengurangan stok.

- Seluruh pesanan tambahan adalah **pesanan pasti**. Baik untuk lapak maupun pelanggan langsung, tekan **Serahkan pesanan** saat semua barang siap. Jumlah lengkap langsung dicatat sebagai penjualan; tidak menunggu laporan sisa atau retur konsinyasi.
- Isi uang yang benar-benar diterima. Barang yang pasti terjual belum tentu langsung dibayar: jika belum dibayar penuh, selisihnya tetap piutang. Akun DANA SETORAN terpilih sebagai bawaan jika sudah tersedia, dan dapat diperiksa sebelum menyimpan.
- Jumlah dan harga harus sesuai pesanan. Sistem menolak penyerahan sebagian, jumlah berlebih, tujuan yang berbeda dan pengiriman ulang dari sesi lain. Status normal **Menunggu → Selesai**; pesanan selesai tidak memiliki jumlah yang belum diserahkan.
- Pengurangan stok hanya sebesar pesanan. Contoh stok 100, pesanan 100 → stok 0. Jika stok 150 dan pesanan 100 → stok gudang tetap 50. Barang yang belum dipesan tidak ikut dihapus.
- Jika stok seluruh pesanan belum cukup, gunakan **Siapkan stok**. Pesanan tidak otomatis membuat produksi atau mencadangkan stok. Pesanan pada tanggal libur menampilkan pengingat; jadwal tidak dipindahkan tanpa keputusan pengguna.
- Sebelum diserahkan, pesanan dapat diubah atau dibatalkan. Sesudah terjual, riwayatnya tidak ditulis ulang. Pesanan dari alur lama tetap dapat ditelusuri beserta pengiriman parsial yang sudah terjadi; riwayat lama tidak otomatis diubah menjadi penjualan.
- **Buat pengiriman** biasa tetap untuk barang titip jual dengan perhitungan terjual/retur/sisa. Pilihan pesanan pada alur tersebut hanya mempertahankan kompatibilitas pesanan lama. Pesanan pasti baru memakai **Serahkan pesanan**.

## Isian cepat retur

### Retur layak dan target produksi

Pada rekonsiliasi, isi **Retur layak**, periksa barang, centang **Retur sudah diperiksa dan layak dijual kembali**, lalu isi **Retur layak dipakai sampai**. Tanggal harus minimal tanggal pencatatan retur. Retur dari pengiriman kemarin dapat dinyatakan layak dengan tanggal hasil pemeriksaan Anda; batas produksi lama tetap tersimpan dan tidak diperpanjang untuk stok lain. Barang rusak tetap masuk kolom Rusak/hilang, bukan retur layak.

Retur yang tersimpan langsung tersedia di stok siap sampai tanggal tersebut. Saat dikirim/dijual lagi, sisa retur berkurang; riwayat penerimaan tidak ditambahkan lagi sebagai stok baru. Jika barang yang sama dikirim dan kembali lagi, stok tetap mengikuti jumlah yang benar-benar ada, bukan jumlah kumulatif seluruh kejadian retur. Harga/biaya historis tetap mengikuti lot asal.

Sesudah mencatat retur, buka Produksi. **Target stok siap 300**, **Retur layak 4**, **Stok siap lain 0** menghasilkan **Produksi baru 296** dan total siap 300. Berlaku per varian. Jika ada stok siap lain 6, produksi baru menjadi 290. Hanya jumlah baru yang disimpan sebagai hasil produksi; stok retur tidak dibuat ulang atau dipindahkan biayanya ke produksi baru.

Jika stok sudah memenuhi target, tidak ada produksi baru yang perlu dicatat. Target di bawah stok yang tersedia tidak menghapus barang. Perubahan stok saat formulir terbuka ditolak agar pengguna memuat ulang hitungan; pengulangan kiriman yang sama tidak membuat produksi ganda. Catat retur sebelum produksi: retur yang baru dimasukkan belakangan tidak menulis ulang produksi yang sudah terposting. Draf produksi lama diberi penjelasan bahwa isinya masih jumlah produksi aktual.

Pada dialog retur/setoran, setelah mengisi retur dan rusak, pengguna dapat mengonfirmasi **Laporan barang lengkap, tidak ada sisa di toko**. Hanya setelah konfirmasi tersebut:

`Terjual baru = barang belum selesai − retur layak − rusak`, dengan sisa di toko nol.

Contoh 50 dikirim, 1 retur layak, 0 rusak → 49 terjual. Harga Rp2.200 menghasilkan penjualan terkonfirmasi Rp107.800. Uang yang benar-benar diterima tetap dicatat terpisah; jika setoran Rp100.000 dan tidak ada transaksi/alokasi lain, sisa piutang Rp7.800.

Jika laporan belum lengkap atau masih ada barang dititipkan, jangan aktifkan konfirmasi lengkap: isi penjualan yang diketahui serta sisa secara manual. Barang retur masuk stok hanya setelah dinyatakan layak dan belum kedaluwarsa. Kerusakan/kehilangan dicatat terpisah; stok negatif dan jumlah melebihi sisa ditolak server.
