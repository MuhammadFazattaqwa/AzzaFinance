# Buku toko dan contoh produksi

Penyesuaian berdasarkan dua foto dan konfirmasi pengguna:

- Notasi `50−1` berarti **50 barang dikirim, 1 barang retur**.
- Kolom uang **Kembali dihilangkan**, karena tidak digunakan.
- Produk, harga jual, bahan/pos biaya, dan template jumlah produksi dimasukkan sebagai master data atas permintaan pemilik; tidak dimasukkan sebagai transaksi usaha riil.
- Daftar 21 nama lapak sudah dikoreksi pemilik. Produk keempat dikonfirmasi sebagai **Tahu Topping Biji**, harga Rp1.800. Produk Martabak pada buku tidak otomatis diasumsikan sama dengan produk ini.

## Master data dan template pemilik

**Alur stok bahan:** gunakan **Stok awal bahan** sekali untuk barang yang sudah tersedia saat mulai mencatat; isian ini menambah saldo persediaan tanpa mencatat kas keluar baru. Untuk bahan yang baru dibeli, gunakan **Catat pembelian** atau **Pembelian dari template**. Pembelian menambah stok dan mencatat kas keluar jika tunai, atau utang jika kredit. Barang yang sama tidak dicatat melalui kedua formulir. Setelah stok tersedia, **Tambah produksi** mencatat pemakaian bahan dan menghasilkan stok produk siap kirim.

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

- Untuk produksi baru, catat pembelian/persediaan bahan yang benar, lalu **Produksi → Tambah produksi**. Hasil produksi tersimpan sebagai lot dan dapat dipilih untuk pengiriman.
- Untuk barang jadi yang memang sudah tersedia saat mulai memakai aplikasi, pemilik dapat membuka **Produksi → Stok awal produk**. Masukkan jumlah aktual, nilai biaya stok (bukan harga jual), batas layak jual, dan dasar pencatatan. Jangan mencatat barang yang sama melalui stok awal dan produksi sekaligus.
- Setelah tersimpan, buka kembali **Distribusi → Buat pengiriman**, lalu pilih produk/lot dan jumlah kirim. Pengiriman hanya memindahkan stok; omzet dan setoran dicatat pada alur rekonsiliasi berikutnya.

Jika tidak ada stok yang memenuhi syarat, formulir menampilkan alasan dan tautan menuju Produksi. Konfirmasi pengiriman dinonaktifkan sampai stok tersedia; stok dan biaya tidak diisi otomatis dari template.

## Koreksi stok awal bahan

Pemilik dapat membuka **Bahan baku → Riwayat pergerakan stok → Koreksi** pada baris Pembukaan → Gudang. Tombol yang sama tersedia melalui **Rincian → Koreksi stok awal**. Isi **Tanggal stok awal yang benar**, jumlah dan total nilai stok yang benar, serta alasan, kemudian **Cek ulang → Simpan**. Tanggal stok awal boleh diperbaiki ke hari yang lebih awal selama periode terkait belum dikunci dan bahan belum dibeli/dipakai berikutnya. Tanggal pencatatan koreksi mengikuti hari penyimpanan, sedangkan jejak pergerakan mempertahankan tanggal bisnis masing-masing.

Koreksi hanya tersedia sebelum bahan dibeli lagi atau digunakan dalam produksi, dengan periode stok awal/pergerakan/target yang belum dikunci. Stok yang ditampilkan saat membuka formulir harus tetap sama ketika disimpan; data yang sudah berubah meminta pengguna memuat ulang. Jumlah nol harus bernilai Rp0; perubahan yang sama persis ditolak. Koreksi tanggal membalik pergerakan aktif pada tanggal asal lalu mencatat penggantinya pada tanggal yang benar. Setiap pembalikan menunjuk baris asal sehingga koreksi berulang tidak membalik baris yang sama berkali-kali.

Sistem menyimpan catatan asli, membalik jumlah/nilai sebelumnya melalui pergerakan koreksi, lalu mencatat jumlah/nilai penggantinya. Tidak ada perubahan kas atau laba dari pencatatan ini. Idempotensi, otorisasi pemilik dan RPC atomik yang sama tetap berlaku; tidak memerlukan migrasi tambahan. Koreksi stok yang sudah dipakai dan koreksi produk jadi masih memerlukan alur terpisah yang belum tersedia.

Jika baris `inventory_movements` sudah terhapus manual tetapi saldo bahan masih ada, jangan menambah stok awal kedua. Untuk bahan yang seluruh riwayatnya kosong dan belum dibeli/dipakai, halaman Bahan baku menyediakan **Pulihkan riwayat**. Pemilik memeriksa saldo yang ditampilkan, memilih tanggal stok awal yang benar dan memberi keterangan. Pemulihan membuat satu catatan berjejak berdasarkan saldo tersebut, tanpa menambah jumlah, nilai persediaan atau kas. Riwayat yang hanya terhapus sebagian memerlukan pemeriksaan lebih lanjut dan tidak dipulihkan otomatis. Gunakan Koreksi/Pulihkan riwayat melalui aplikasi untuk menjaga saldo dan pergerakan tetap sesuai.

## Kalkulator produksi

Menu Produksi → **Kalkulator & contoh produksi**, atau `/production/calculator`.

Template tersimpan terbaru langsung dibuka saat masuk kalkulator. Jumlah dan harga dapat diubah, disimpan, lalu dibuka kembali. Server memvalidasi isian dan menghitung ulang ringkasannya. Template tidak memposting produksi, mengurangi stok, menambah omzet aktual, atau menggerakkan kas.

### Pembelian harian dari template

Di **Bahan baku**, pilih **Pembelian dari template**. Sistem memakai template tersimpan terbaru yang valid; jika ada beberapa, pilih melalui daftar template. Jika belum ada, **Siapkan template harian** membuka kalkulator. Dari kalkulator, tombol **Gunakan untuk pembelian** memakai angka yang sedang ditampilkan, termasuk perubahan yang belum disimpan.

Jika nama bahan belum ada di master, tombol terlebih dahulu membuka **Daftarkan bahan dari template**. Periksa nama, satuan stok, dan harga acuan; satuan awal `unit` dapat disesuaikan sebelum transaksi. Pilih **Cek ulang → Simpan → Selesai**, lalu buka lagi **Pembelian dari template**. Pendaftaran menyimpan semua bahan baru dalam satu transaksi tanpa menambah stok atau menggerakkan kas, serta mempertahankan ID/satuan/harga bahan yang sudah ada. Daftar yang kosong tidak lagi diarahkan ke formulir pembelian dengan pilihan bahan kosong.

Formulir pembelian terisi daftar bahan, jumlah pembelian satu siklus dan total biaya per baris (`jumlah dibeli × harga per satuan`). Jumlah bahan terpakai, biaya langsung produksi dan pengali siklus bulanan tidak dimasukkan sebagai pembelian tambahan. Cocokkan satuan stok; tidak ada konversi otomatis. Nama tidak aktif atau ganda tetap perlu dipilih manual, dengan nama template dan nominal tetap terlihat. Baris biaya Rp0 atau melebihi batas diberi petunjuk untuk diperbaiki.

Sesuaikan pembelian aktual hari itu, hapus bahan yang tidak dibeli, isi tanggal dan akun pembayaran atau status kredit. Isian pemasok dihapus sesuai permintaan pemilik. Pilih **Cek ulang → Simpan**. Hanya tahap Simpan yang menambah stok dan mencatat pembayaran/utang melalui alur pembelian biasa. Stok lama tetap ditambahkan dengan pembelian baru, dan template tidak diubah oleh transaksi pembelian. Pembelian kredit diberi nama berdasarkan referensi pembelian sehingga beberapa utang tetap dapat dibedakan. Lanjutkan **Produksi → Tambah produksi** untuk mencatat pemakaian bahan dan hasil produk; pembelian sendiri belum menambah stok produk siap kirim.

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

## Isian cepat retur

Pada dialog retur/setoran, setelah mengisi retur dan rusak, pengguna dapat mengonfirmasi **Laporan barang lengkap, tidak ada sisa di toko**. Hanya setelah konfirmasi tersebut:

`Terjual baru = barang belum selesai − retur layak − rusak`, dengan sisa di toko nol.

Contoh 50 dikirim, 1 retur layak, 0 rusak → 49 terjual. Harga Rp2.200 menghasilkan penjualan terkonfirmasi Rp107.800. Uang yang benar-benar diterima tetap dicatat terpisah; jika setoran Rp100.000 dan tidak ada transaksi/alokasi lain, sisa piutang Rp7.800.

Jika laporan belum lengkap atau masih ada barang dititipkan, jangan aktifkan konfirmasi lengkap: isi penjualan yang diketahui serta sisa secara manual. Barang retur masuk stok hanya setelah dinyatakan layak dan belum kedaluwarsa. Kerusakan/kehilangan dicatat terpisah; stok negatif dan jumlah melebihi sisa ditolak server.
