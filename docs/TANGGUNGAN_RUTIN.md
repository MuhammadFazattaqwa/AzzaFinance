# Ketetapan tanggungan rutin

Sumber: daftar dan konfirmasi pemilik pada percakapan 29 Desember 2026. Nominal adalah **per kejadian**, bukan saldo pokok utang dan bukan transaksi yang dianggap sudah dibayar.

| Frekuensi | Tanggungan | Nominal |
|---|---|---:|
| Harian | Bayaran Emy — hanya jika hadir | Rp60.000 |
| Harian | Arisan | Rp110.000 |
| Harian | Belanja | Rp50.000 |
| Harian | Cicilan kredit motor | Rp41.000 |
| Harian | Cicilan alat usaha | Rp20.000 |
| Harian | Mama Titik — dipotong langsung dari setoran | Rp50.000 |
| Harian | PKK Seduri | Rp30.000 |
| Mingguan | Bank Amarta | Rp135.500 |
| Setiap 5 hari, mulai 12 Januari 2027 | Faza | Rp250.000 |
| Mingguan | Mbak Jum | Rp200.000 |
| 2 mingguan | Bank Mekar | Rp215.000 |
| 2 mingguan | BTPN | Rp580.000 |
| Bulanan | Bank Jatim (tertulis BAMK JATIM pada daftar) | Rp4.700.000 |
| Bulanan | Bank BRI Ayah | Rp2.080.000 |
| Bulanan | Bank BRI KUR | Rp1.180.000 |
| Bulanan | Bank Bina Arta | Rp990.000 |
| Bulanan | Hutang PKK Ketok | Rp400.000 |

Total ketetapan setelah pembaruan jadwal: harian **Rp361.000** saat Emy hadir; mingguan **Rp335.500** (Amarta + Mbak Jum); 2 mingguan **Rp795.000**; bulanan **Rp9.350.000**; Faza **Rp250.000 setiap 5 hari**. Faza dipindahkan dari kelompok mingguan, sehingga tidak dihitung dua kali. Total antarfrekuensi tidak langsung dijumlah atau dikalikan empat minggu menjadi nilai bulanan rekaan.

## Jadwal pembayaran yang dikonfirmasi

| Tanggungan | Jadwal |
|---|---|
| Bank Amarta | Setiap Rabu |
| Mbak Jum | Setiap Minggu |
| BTPN | Senin setiap 14 hari, mulai 4 Januari 2027; berikutnya 18 Januari dan 1 Februari |
| Bank Mekar | Selasa setiap 14 hari, mulai 5 Januari 2027; berikutnya 19 Januari dan 2 Februari |
| Faza | Setiap 5 hari mulai 12 Januari 2027; berikutnya 17, 22, 27 Januari, dan 1 Februari |
| Bank Jatim | Hari terakhir setiap bulan, termasuk 28/29 Februari |
| Bank BRI Ayah | Tanggal 26 |
| Bank BRI KUR | Tanggal 20 |
| Bank Bina Arta | Tanggal 10 |
| Hutang PKK Ketok | Tanggal 5 |

Pemilik meminta jadwal dua mingguan dimulai Januari 2027; acuan yang digunakan adalah Senin dan Selasa pertama bulan tersebut. Tanggal Faza mengikuti rencana awal pemilik dan dapat disesuaikan melalui **Atur ketetapan** jika kebutuhan kiriman berubah. Tidak ada jadwal Faza sebelum 12 Januari 2027 yang dicadangkan dari aturan ini. Tanggal tinjauan dapat dipilih di halaman tanggungan untuk memeriksa kejadian mendatang; meninjau masa depan tidak memposting pembayaran.

## Aturan yang dikonfirmasi pemilik

- Harian berlaku **setiap hari kalender**.
- Cadangan kas membawa jadwal aktif yang belum dibayar sejak tanggal mulai ke hari berikutnya. Tidak ada tanggungan sebelum tanggal mulai yang dikarang. Jika nominal atau jadwal berubah, jumlah hari sebelumnya disimpan sebagai snapshot; perubahan ini tidak memposting kas. Status lunas tidak menghapus riwayat. Penutupan manual ditolak jika masih ada sisa pembayaran tercatat atau saldo utang diketahui masih positif. Jika saldo utang yang dikonfirmasi habis dibayar, sisa proyeksi jadwal dihentikan tanpa mengubah snapshot lama.
- Jika Emy tidak masuk, bayaran hari itu **Rp0**. Kehadiran yang belum dicatat belum dianggap hadir atau absen. Untuk perencanaan kas, Rp60.000 tetap dicadangkan sampai status diketahui; pembayaran ditolak sampai kehadiran dinyatakan hadir.
- Arisan, belanja, dan bayaran Emy **berkelanjutan**, tanpa tombol lunas keseluruhan.
- Tanggungan lain aktif tanpa perkiraan tanggal akhir. Pemilik dapat **Tandai lunas** dengan tanggal dan alasan. Tindakan ini menghentikan kejadian berikutnya setelah tanggal lunas; tidak membuat pembayaran, menghapus riwayat, atau mengubah saldo utang lain.
- Jadwal yang dikonfirmasi di atas disimpan terpisah dari nominal awal. Setelah menerapkan 17 nominal, gunakan **Terapkan jadwal pemilik** satu kali. Penerapan ulang tidak menimpa perubahan pemilik; perubahan berikutnya menggunakan **Atur ketetapan**. Jadwal baru yang belum lengkap tetap diberi peringatan, bukan tanggal rekaan.

## Mengatur nominal dan jadwal

Buka **Tanggungan rutin → ⋯ → Ubah**. Isian utama hanya **Nama tanggungan**, **Nominal per pembayaran**, **Jadwal pembayaran**, dan **Mulai berlaku**. Untuk PKK Seduri: nominal Rp30.000, jadwal **Setiap hari**, mulai **1 Januari 2027** bila belum ada riwayat yang mengunci tanggal awal.

- **Setiap minggu:** pilih hari pembayaran.
- **Setiap 2 minggu:** tentukan pembayaran pertama; harinya mengikuti tanggal itu, sehingga tidak perlu mengisi dua pengaturan yang bisa bertentangan.
- **Setiap bulan:** pilih tanggal atau **Akhir bulan**.
- **Setiap beberapa hari:** isi jumlah hari pengulangan dan pembayaran pertama, misalnya Faza setiap 5 hari mulai 12 Januari 2027.

Periksa ringkasan, tekan **Cek ulang**, lalu **Simpan**. Tanggal pencatatan tidak perlu diisi: server mencatat tanggal pengaturan secara otomatis. Tanggal mulai/pembayaran pertama boleh di masa depan; menyimpan jadwal tidak membuat pembayaran kas.

Tanggal mulai hanya dapat diganti selama belum ada tagihan tersimpan, pembayaran, atau kehadiran untuk tanggungan itu. Setelah dipakai, tanggal awal dikunci dan pembayaran lama tetap dipertahankan. Nominal dan jadwal berikutnya tetap dapat diatur. Tanggungan yang belum mulai juga dapat disesuaikan kembali tanpa membuat tagihan lama.

**Pengaturan tambahan** menampung cara pembayaran, toko potongan, hubungan utang, kehadiran dan catatan. Untuk mengubah nominal/jadwal biasa, biarkan bagian tersebut seperti semula. Ketentuan khusus Emy, arisan, belanja dan potongan Mama Titik tetap berlaku.

## Kas harian dan potongan Mama Titik

Saat Emy hadir: nominal harian Rp361.000 terdiri dari **Rp311.000 kebutuhan kas terpisah** dan **Rp50.000 potongan setoran**. Saat Emy tidak masuk: nominal menjadi Rp301.000, yaitu **Rp251.000 kebutuhan kas terpisah** dan Rp50.000 potongan.

Contoh dengan tagihan Mama Titik Rp220.000: setoran neto yang diterima Rp170.000 dan potongan tanggungan Rp50.000. Sistem mencatat:

- Omzet terkonfirmasi tetap Rp220.000.
- Kas bertambah **Rp170.000** saja.
- Potongan nonkas Rp50.000 mengurangi piutang dan memenuhi tanggungan Mama Titik pada tanggal kewajiban yang dipilih.
- Tidak ada kas masuk Rp220.000 fiktif dan tidak ada kas keluar kedua Rp50.000.
- Jika tidak ada tagihan/alokasi lain, piutang tersisa Rp0.

Saat rekonsiliasi atau pencatatan setoran baru Mama Titik, isi **Setoran sebelum potongan (Rp)**. Potongan tanggungan aktif pada tanggal uang diterima otomatis terisi selama belum dibayar: Rp223.500 sebelum potongan − Rp50.000 = **kas diterima Rp173.500**. Periksa ringkasan **Cek ulang**, lalu simpan. Ketetapan saja tidak membuat transaksi kas; potongan dibukukan bersama setoran. Jika hari itu sudah dipotong penuh, potongan berikutnya tidak otomatis diulang. Potongan sebagian dan cicilan terakhir yang lebih kecil didukung; total per tanggal tidak boleh melebihi ketetapan maupun saldo utang yang sudah diketahui. Draf lama tetap memakai nominal kas neto dan diberi keterangan agar tidak dikurangi dua kali.

Untuk setoran lama yang keliru dicatat Rp223.500 sebelum potongan, pemilik dapat memilih **Terapkan potongan** pada baris setoran di menu Retur & setoran. Periksa potongan Rp50.000 dan hasil kas Rp173.500, lalu **Cek ulang → Simpan → Selesai**. Koreksi memakai tanggal serta akun setoran asal, menyimpan jurnal penyesuaian dan jejak audit tanpa menghapus catatan awal. Jika tanggungan hari itu sudah dibayar lewat potongan, pembayaran tersebut dihubungkan ke koreksi, sehingga utang tidak berkurang dua kali. Jika belum, pembayaran tanggungan dibuat bersama koreksi kas. Tombol hanya ditawarkan bila sisa setoran cukup dan tanggalnya belum dikunci; bila kas sudah dialokasikan melebihi jumlah neto, alokasinya perlu diperiksa dahulu. Koreksi bukan pengeluaran kas tambahan.

Kolom **Belum dialokasikan** menunjukkan kas yang belum dikaitkan ke tagihan penjualan, bukan jumlah potongan tanggungan. Setoran/potongan sebelum tagihan dapat dialokasikan setelah penjualan dikonfirmasi, tanpa kas tambahan.

## Pencatatan dan anggaran

- Menu **Keuangan → Tanggungan rutin**, rute `/finance/recurring`.
- Tombol **Bayar** membuka tiga isian: **Nominal**, **Tanggal bayar**, dan **Sumber dana**. Tekan **Cek ulang**, periksa ringkasan, lalu **Simpan**. Tidak ada pilihan klasifikasi laba pada formulir. Sistem mencatat uang yang sudah dibayar; aplikasi tidak mengirim transfer bank.
- Tanggungan dan utang memakai satu transaksi pembayaran. Kas berkurang sekali, pembayaran jadwal dan riwayat utang bertambah bersamaan. Tombol Bayar pada utang yang tertaut menggunakan alur yang sama; server menolak jalur pembayaran lama yang dapat menggandakan transaksi.
- Empat belas tanggungan pemilik selain Emy/arisan/belanja memiliki catatan utang terkait. Sisa pokok yang belum diberikan ditampilkan **Belum diisi**, bukan dianggap nol atau diperkirakan dari nominal cicilan. Pembayaran tetap tercatat dengan rincian saldo yang belum diketahui. Isi saldo aktual melalui **⋯ → Isi saldo utang** satu kali; pembayaran sebelumnya tidak dikurangkan lagi dari saldo saat ini.
- Untuk saldo yang sudah dikonfirmasi, pembayaran melunasi biaya yang sudah terutang, bunga yang sudah terutang, kemudian pokok. Tidak ada bunga baru yang dikarang atau bunga pembukaan yang dibebankan ulang. Ini kebijakan alokasi saldo terutang, bukan perhitungan amortisasi kontrak bank. Rincian bunga masa depan, penyesuaian, dan koreksi transaksi tetap memerlukan pengembangan/validasi sebelum akuntansi produksi.
- Jika rincian pembayaran historis belum diketahui, laporan laba tetap ditandai sementara secara internal; menyederhanakan formulir tidak mengubah seluruh cicilan menjadi beban laba. Bayaran Emy otomatis merupakan beban operasional.
- Nominal cicilan tidak dipakai untuk menebak saldo utang, bunga, tenor atau tanggal lunas.
- Anggaran memisahkan kebutuhan operasional dan minimum utang yang berasal dari jadwal tertaut, sehingga tidak mengurangi kas dua kali. Saldo utang yang sudah diketahui membatasi total proyeksi cicilan, termasuk cicilan terakhir yang lebih kecil. Potongan setoran tidak dikurangkan lagi dari kas aktual neto. Jadwal yang belum diketahui diberi peringatan bahwa anggaran belum lengkap.
- Nilai ketetapan dapat disesuaikan oleh pemilik dengan jejak audit; pembayaran yang sudah dicatat mempertahankan snapshot nominal kejadian.
- Ketika saldo utang terkonfirmasi habis dibayar, utang dan tanggungan otomatis lunas bersama. Jadwal aktif berhenti dan tanggungan berpindah ke arsip **Tanggungan lunas**. Untuk saldo yang belum diketahui, pemilik mengonfirmasi lunas secara manual setelah sisa pembayaran tercatat selesai. Emy, arisan, dan belanja tetap berkelanjutan.

## Hari libur usaha

Pilih **Tanggungan rutin → Tandai libur**. Isi tanggal mulai/akhir (boleh direncanakan), alasan, dan centang tanggungan yang **tidak dibayar** pada rentang itu. Tidak ada tanggungan yang otomatis dicentang. Contoh: centang Emy dan belanja untuk libur Tahun Baru; arisan dan cicilan yang tidak dicentang tetap berjalan. Jika Mama Titik ikut dicentang, potongan otomatis tidak ditawarkan untuk tanggal libur tersebut.

Pilihan ini melewati kejadian jadwal yang dipilih, bukan menandai utang lunas. Saldo pokok/bunga/biaya tetap, tidak ada kas yang keluar, tanggal jatuh tempo tidak digeser, dan jadwal normal kembali sesudah rentang libur. Hari sebelumnya yang belum dibayar tetap dicadangkan. Emy yang dipilih libur ditampilkan Rp0/tidak masuk; ubah pilihan libur sebelum mencatat hadir atau membayar tanggal itu.

Sistem menolak peniadaan tanggungan yang sudah dibayar, rentang libur bertumpuk, dan perubahan pada periode terkunci. Buka **Hari libur → Ubah libur** untuk memperbaiki rentang/pilihan, atau **Batalkan libur** jika usaha jadi buka. Pembatalan mengaktifkan kembali jadwal yang semula dilewati dan tetap menyimpan riwayat. Tidak ada pembayaran historis yang dihapus.

## Persistensi dan setup

Penyimpanan aplikasi hanya Supabase. Ikuti [panduan setup](SUPABASE_SETUP.md), isi `.env.local`, terapkan seluruh migrasi, jalankan `npm.cmd run db:bootstrap`, lalu `npm.cmd run db:owner-setup`.

Setup menyimpan 17 ketetapan, jadwal terkonfirmasi, dan hubungan utang secara idempoten; tidak membuat pembayaran, saldo awal atau stok. Tanggal aktif ketetapan untuk usaha baru adalah tanggal setup. Saldo utang yang belum diberikan tetap **Belum diisi**. Pengguna dapat meninjau dan mengubah ketetapan melalui aplikasi.

Rencana Dana telah dihapus dari navigasi, dashboard dan formulir. Migrasi `202612300007_retire_fund_plans.sql` mengarsipkan rencana lama sehingga tidak lagi memengaruhi anggaran, serta menolak pembuatan rencana baru. Referensi transaksi yang sudah terjadi tetap disimpan untuk audit.

Sebelum database lokal dihapus, ketetapan dan dua pembayaran manual disisihkan di `supabase/review/local-owner-records.json` untuk verifikasi. Berkas ini tidak diimpor otomatis dan tidak membawa saldo awal/transaksi fiktif lainnya. Untuk memindahkan pembayaran, verifikasi dahulu bahwa transaksi memang riil dan petakan ke akun dana asli.
