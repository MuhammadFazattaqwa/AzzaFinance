import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PageHeader } from "@/components/data/page-header";
import type { Role } from "@/lib/domain/types";

function GuideStep({
  id,
  number,
  title,
  summary,
  href,
  action,
  children,
  open = false,
}: {
  id: string;
  number: number;
  title: string;
  summary: string;
  href: string;
  action: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <li id={id}>
      <details className="guide-step" open={open}>
        <summary>
          <span className="guide-number">{number}</span>
          <span>
            <strong>{title}</strong>
            <small>{summary}</small>
          </span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="guide-step-body">
          {children}
          <Link className="guide-menu-link" href={href}>
            {action}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </details>
    </li>
  );
}

export function UsageGuide({ role }: { role: Role }) {
  const owner = role === "owner";
  return (
    <>
      <PageHeader
        title="Panduan penggunaan"
        description="Ikuti urutan ini untuk mencatat usaha dari bahan dibeli sampai uang diterima."
      />
      <div className="usage-guide">
        <nav className="guide-flow" aria-label="Urutan kerja harian">
          <a href="#beli">Beli bahan</a>
          <ArrowRight size={15} aria-hidden="true" />
          <a href="#produksi">Produksi</a>
          <ArrowRight size={15} aria-hidden="true" />
          <a href="#kirim">Kirim ke lapak</a>
          <ArrowRight size={15} aria-hidden="true" />
          <a href="#setoran">Retur & setoran</a>
        </nav>
        <section
          className="panel guide-preparation"
          aria-labelledby="guide-preparation-title"
        >
          <h2 id="guide-preparation-title">Pertama kali memakai aplikasi</h2>
          <p>
            Produk, harga, bahan, nama lapak, dan template produksi sudah
            disiapkan. Periksa satuan pembelian bahan dan satuan jual produk.
            Template perhitungan belum mencatat belanja atau menggerakkan kas.
          </p>
          {owner ? (
            <ol>
              <li>
                Buka <Link href="/settings">Pengaturan → Tambah akun</Link>.
                Buat kas/rekening yang dipakai dan isi saldo awal sesuai uang
                yang benar-benar tersedia. Saldo awal dicatat sekali.
              </li>
              <li>
                Buka <Link href="/materials">Belanja bahan baku</Link>. Periksa
                daftar bahan, satuan pembelian dan harga acuan. Catat pembelian
                per tanggal, tanpa stok awal atau sisa bahan.
              </li>
              <li>
                Jika produk jadi sudah tersedia, buka{" "}
                <Link href="/production">Produksi → Stok awal produk</Link>. Isi
                jumlah, total biaya stok, dan batas layak jual. Barang yang sama
                cukup dicatat sekali, melalui stok awal atau hasil produksi.
              </li>
            </ol>
          ) : (
            <p>
              Pemilik menyiapkan akun pembayaran, saldo awal, dan stok yang
              sudah tersedia. Setelah itu Anda dapat mencatat pembelian dan
              kegiatan harian sesuai hak akses.
            </p>
          )}
          <p className="guide-note">
            Bahan dicatat pada tanggal belanja. Tanggal berikutnya menampilkan
            jumlah 0 sampai ada pembelian baru; riwayat sebelumnya tetap bisa
            dibuka. Stok awal produk jadi tetap tersedia untuk barang yang sudah
            siap dijual sebelum pencatatan dimulai.
          </p>
        </section>
        <section aria-labelledby="guide-daily-title">
          <h2 id="guide-daily-title" className="guide-section-title">
            Urutan pencatatan harian
          </h2>
          <ol className="guide-steps">
            <GuideStep
              id="beli"
              number={1}
              title="Catat pembelian bahan baku"
              summary="Catat jumlah dan biaya per tanggal; pembayaran tunai mengurangi kas."
              href="/materials"
              action="Buka Bahan baku"
              open
            >
              <ol>
                <li>
                  Pilih <strong>Catat pembelian</strong>, atau{" "}
                  <strong>Pembelian dari template</strong> untuk mengisi daftar
                  bahan dari template tersimpan. Isi tanggal dan akun pembayaran
                  jika dibayar tunai.
                </li>
                <li>
                  Pilih bahan, isi <strong>Jumlah dibeli</strong> dan{" "}
                  <strong>total biaya baris</strong>
                  sesuai pembelian aktual.
                </li>
                <li>
                  Jika belum dibayar, centang{" "}
                  <strong>Pembelian kredit / belum dibayar</strong>. Kas belum
                  berkurang.
                </li>
                <li>
                  Klik <strong>Cek ulang → Simpan</strong>, lalu periksa
                  pembelian pada tanggal yang dipilih.
                </li>
              </ol>
              <p className="guide-note">
                Dari kalkulator, tombol <strong>Gunakan untuk pembelian</strong>{" "}
                memakai angka yang sedang Anda edit. Periksa jumlah yang
                benar-benar dibeli hari ini dan sesuaikan biaya aktual. Template
                tidak dikurangi sisa bahan. Jika tidak membeli suatu bahan, isi
                jumlah dan biaya 0 atau hapus baris. Jumlah siklus bulanan tidak
                menggandakan pembelian. Beberapa pembelian pada tanggal yang
                sama dijumlahkan hanya pada tanggal tersebut.
              </p>
              <p className="guide-note">
                Harga acuan adalah patokan. Total belanja mengikuti biaya
                aktual. Pembelian yang sudah tercatat di sini tidak perlu
                dicatat ulang sebagai pengeluaran manual.
              </p>
            </GuideStep>
            <GuideStep
              id="produksi"
              number={2}
              title="Catat hasil produksi"
              summary="Tentukan target stok siap setelah memperhitungkan retur layak."
              href="/production"
              action="Buka Produksi"
            >
              <ol>
                <li>
                  Pilih <strong>Tambah produksi</strong>, lalu isi tanggal
                  produksi.
                </li>
                <li>
                  Catat retur layak terlebih dahulu. Tambahkan jenis produk,
                  <strong> Target stok siap</strong>, serta tanggal{" "}
                  <strong>Produksi baru layak jual sampai</strong>.
                </li>
                <li>
                  Klik <strong>Cek ulang → Simpan</strong>. Lihat hasilnya pada{" "}
                  <strong>Lot & stok siap</strong>.
                </li>
              </ol>
              <p className="guide-example">
                Contoh: target 300 Tahu Bakso, ada retur layak 4 dan tidak ada
                stok siap lain → produksi baru 296, sehingga total siap 300.
                Perhitungan berlaku per produk. Ini belum menjadi penjualan atau
                uang masuk. Belanja bahan dicatat terpisah per tanggal; biaya
                tidak dibagi per produk.
              </p>
              <p className="guide-note">
                <Link href="/production/calculator">Kalkulator produksi</Link>{" "}
                membantu menghitung rencana. Menyimpan template di kalkulator
                belum mencatat hasil produksi aktual.
              </p>
            </GuideStep>
            <GuideStep
              id="kirim"
              number={3}
              title="Kirim produk ke lapak"
              summary="Produk berpindah dari stok gudang ke lapak tujuan."
              href="/distribution"
              action="Buka Distribusi"
            >
              <p className="guide-note">
                Ada pesanan tambahan? Buka tab{" "}
                <strong>Pesanan → Tambah pesanan</strong>, pilih lapak atau
                pelanggan langsung, lalu isi produk, jumlah, harga dan rencana
                kirim. Pesanan belum mengubah stok atau uang. Saat seluruh
                barang siap, tekan <strong>Serahkan pesanan</strong>. Semua
                jumlah pesanan langsung tercatat terjual, termasuk pesanan
                lapak, tanpa laporan sisa atau retur. Nominal pembayaran penuh
                otomatis terisi; periksa akun penerima, lalu simpan agar uang
                masuk tercatat. Sesuaikan nominal jika uang aktual berbeda;
                bagian yang belum dibayar menjadi piutang. Status pembayaran
                terlihat terpisah dari penyerahan barang. Stok berkurang hanya
                sebesar pesanan, bukan seluruh stok gudang.
              </p>
              <ol>
                <li>
                  Pilih <strong>Buat pengiriman</strong>, isi tanggal kirim dan
                  lapak tujuan.
                </li>
                <li>
                  Pilih <strong>Produk</strong> lalu isi jumlah kirim. Stok
                  retur dan produksi baru digabung; sistem mengambil retur
                  terlebih dahulu. Tambahkan baris untuk jenis produk lain.
                </li>
                <li>
                  Periksa harga setoran per unit yang terisi dari harga lapak
                  atau katalog, lalu <strong>Cek ulang → Simpan</strong>.
                </li>
              </ol>
              <p className="guide-note">
                Jika pilihan produk kosong, stok produk jadi belum tersedia,
                sudah habis, atau melewati batas layak jual. Catat produksi atau
                stok awal yang benar terlebih dahulu. Pengiriman belum menjadi
                omzet atau uang diterima.
              </p>
            </GuideStep>
            <GuideStep
              id="setoran"
              number={4}
              title="Catat barang terjual, retur, dan setoran"
              summary="Saat mengambil laporan lapak, biasanya pagi berikutnya."
              href="/settlements"
              action="Buka Setoran & retur"
            >
              <ol>
                <li>
                  Pilih <strong>Rekonsiliasi</strong> pada pengiriman terkait.
                  Periksa tanggal pencatatan, tanggal penjualan sebenarnya, dan
                  tanggal uang diterima.
                </li>
                <li>
                  Isi jumlah{" "}
                  <strong>
                    Terjual, Retur layak, Rusak / hilang, dan Sisa di lapak
                  </strong>
                  . Jangan menganggap barang yang belum dilaporkan sudah
                  terjual.
                </li>
                <li>
                  Jika laporan lengkap dan tidak ada barang tersisa, aktifkan{" "}
                  <strong>
                    Laporan barang lengkap, tidak ada sisa di toko
                  </strong>
                  . Setelah retur/rusak diisi, sistem menghitung jumlah terjual.
                </li>
                <li>
                  Isi <strong>Retur layak</strong> untuk barang yang akan dijual
                  kembali besok. Retur otomatis menjadi stok siap untuk hari
                  setelah tanggal penjualan, tanpa centang atau mengisi tanggal
                  lagi. Jika penjualan kemarin baru dicatat hari ini, retur
                  langsung tersedia hari ini. Barang tidak layak diisi sebagai
                  <strong> Rusak / hilang</strong> dan tidak masuk stok siap.
                </li>
                <li>
                  Isi <strong>Setoran diterima</strong> sebesar uang yang
                  benar-benar diterima serta akun penerimanya. Boleh nol jika
                  belum membayar, kemudian <strong>Cek ulang → Simpan</strong>.
                </li>
              </ol>
              <p className="guide-example">
                Contoh laporan lengkap: 50 dikirim, 1 retur layak, tanpa rusak
                atau sisa → 49 terjual. Harga Rp2.200 menghasilkan tagihan
                Rp107.800. Jika setoran Rp100.000, tersisa piutang Rp7.800 untuk
                kiriman ini.
              </p>
              <p className="guide-note">
                Jika menerima uang belakangan, gunakan{" "}
                <strong>Catat setoran saja</strong>. Akun DANA SETORAN terpilih
                otomatis jika sudah tersedia, dan uangnya langsung dikaitkan ke
                tagihan lapak yang paling lama. Kelebihan uang tersimpan untuk
                tagihan berikutnya. Setoran yang sudah diisi saat rekonsiliasi
                cukup dicatat sekali.
              </p>
              <p className="guide-note">
                Mama Titik: isi <strong>Setoran sebelum potongan</strong>. Jika
                tanggungan hari itu belum dibayar, potongan Rp50.000 otomatis
                terisi. Contoh Rp223.500 dikurangi Rp50.000 menghasilkan kas
                diterima Rp173.500. Periksa ringkasan sebelum menyimpan; jangan
                catat potongan lagi sebagai pengeluaran kas.
              </p>
              <p className="guide-note">
                Angka <strong>Belum dialokasikan</strong> berarti uang yang
                belum dikaitkan ke tagihan penjualan. Untuk setoran lama yang
                keliru dicatat sebelum potongan, pemilik dapat memakai{" "}
                <strong>Terapkan potongan</strong> pada baris setoran jika
                tersedia. Riwayat awal tetap tersimpan; pembayaran tanggungan
                yang sudah tercatat tidak dibayar dua kali.
              </p>
            </GuideStep>
            {owner && (
              <GuideStep
                id="tanggungan"
                number={5}
                title="Catat pembayaran tanggungan"
                summary="Pembayaran dicatat sekali dan memperbarui utang yang terhubung."
                href="/finance/recurring"
                action="Buka Tanggungan rutin"
              >
                <ol>
                  <li>
                    Pilih tanggal yang ditinjau. Periksa kehadiran Emy; pada
                    hari tidak masuk, bayarannya Rp0.
                  </li>
                  <li>
                    Tekan <strong>Bayar</strong> pada tanggungan terkait. Isi
                    nominal yang dibayar, tanggal bayar, dan sumber dana.
                  </li>
                  <li>
                    Pilih <strong>Cek ulang → Simpan</strong> setelah pembayaran
                    benar-benar dilakukan. Aplikasi mencatat pembayaran, tidak
                    mengirim transfer bank.
                  </li>
                  <li>
                    Utang tertaut ikut diperbarui; pembayaran yang sama tidak
                    perlu dicatat lagi melalui menu Utang. Nominal cicilan bukan
                    saldo total utang. Isi saldo utang sebenarnya saat
                    diketahui.
                  </li>
                </ol>
                <p className="guide-note">
                  Lunas keseluruhan dipakai ketika kewajiban benar-benar
                  selesai. Tanggungan yang selesai masuk arsip, sedangkan Emy,
                  arisan, dan belanja tetap berkelanjutan.
                </p>
                <p className="guide-note">
                  Untuk memeriksa dan mengekspor riwayat, buka{" "}
                  <Link href="/reports?view=recurring">
                    Laporan → Tanggungan
                  </Link>
                  . Pilih Pembayaran tanggungan untuk melihat tanggal bayar,
                  tanggal kewajiban, nominal, dan sumber dana. Pilih Jadwal
                  tanggungan untuk melihat yang terbayar, sebagian, atau belum
                  dibayar sampai akhir periode. Potongan Mama Titik tercatat
                  sebagai potongan setoran, tanpa pembayaran kas kedua.
                </p>
                <p className="guide-note">
                  Saat usaha tutup, tekan <strong>Tandai libur</strong>. Pilih
                  tanggal mulai/akhir dan centang tanggungan yang tidak dibayar
                  pada rentang itu. Yang tidak dicentang tetap berjalan. Jadwal
                  tidak digeser otomatis dan saldo utang tidak berkurang.
                  Pembayaran lama tidak bisa ditiadakan. Jika usaha jadi buka,
                  gunakan <strong>Hari libur → Batalkan libur</strong> agar
                  jadwal berlaku kembali.
                </p>
              </GuideStep>
            )}
            <GuideStep
              id="periksa"
              number={owner ? 6 : 5}
              title="Periksa catatan hari ini"
              summary="Cocokkan barang, uang diterima, dan laporan sebelum menutup hari."
              href="/daily-book"
              action="Buka Buku toko harian"
            >
              <ol>
                <li>
                  Di <strong>Buku toko harian</strong>, pilih tanggal kirim dan
                  tanggal uang diterima. Keduanya boleh berbeda.
                </li>
                <li>
                  Cocokkan jumlah per jenis barang, retur/rusak, sisa di lapak,
                  setoran, dan piutang. Pembayaran yang belum dialokasikan perlu
                  diperiksa.
                </li>
                <li>
                  Periksa kas/rekening di{" "}
                  <Link href="/finance/transactions">Transaksi</Link> dan hasil
                  usaha di <Link href="/reports">Laporan</Link>. Pemilik dapat
                  membuka Harian: omzet mengikuti kiriman asal, sedangkan laba
                  adalah omzet dikurangi belanja bahan hari sebelumnya dan biaya
                  operasional hari kiriman. Cicilan ditampilkan terpisah.
                </li>
              </ol>
              <p className="guide-note">
                Cocokkan dengan uang dan barang sebenarnya. Setiap pencatatan
                memakai Cek ulang lalu Simpan. Simpan draf hanya menyimpan
                isian; transaksi belum diposting.
              </p>
            </GuideStep>
          </ol>
        </section>
        <section
          className="panel guide-questions"
          aria-labelledby="guide-questions-title"
        >
          <h2 id="guide-questions-title">Yang sering membingungkan</h2>
          <details>
            <summary>
              Mengapa jumlah bahan kembali 0 saat berganti tanggal?
            </summary>
            <p>
              Angka itu adalah jumlah dibeli pada tanggal yang dipilih. Contoh:
              tanggal 31 beli 140, lalu tanggal 1 beli 10. Tanggal 1 menampilkan
              10; catatan tanggal 31 tetap 140. Tidak ada data lama yang dihapus
              saat berganti hari.
            </p>
          </details>
          <details>
            <summary>Bagaimana melihat belanja tanggal sebelumnya?</summary>
            <p>
              Buka Belanja bahan baku, pilih Tanggal belanja, lalu Tampilkan.
              Ringkasan dan riwayat pembelian mengikuti tanggal tersebut.
              Catatan persediaan dari alur sebelumnya tersedia sebagai arsip.
            </p>
          </details>
          <details>
            <summary>Apa bedanya jumlah produksi, omzet, dan setoran?</summary>
            <p>
              Jumlah produksi adalah barang yang dibuat. Omzet berasal dari
              barang yang benar-benar terjual. Setoran adalah uang yang
              diterima. Ketiganya dicatat pada tahap dan tanggal masing-masing.
            </p>
          </details>
          {owner && (
            <details>
              <summary>Bagaimana jika setoran diterima terlambat?</summary>
              <p>
                Setoran kiriman tanggal 5 yang diterima tanggal 10 tetap
                menambah setoran untuk kiriman tanggal 5. Kas masuk tetap pada
                tanggal 10. Buka{" "}
                <Link href="/reports?view=daily&section=receipts">
                  Laporan → Harian → Setoran per pengiriman
                </Link>{" "}
                untuk memeriksa kedua tanggal. Uang yang belum terhubung ke
                tagihan tidak dipasangkan ke tanggal kiriman secara sembarang.
              </p>
              <p>
                Belanja bahan tanggal 4 menjadi biaya untuk kiriman tanggal 5.
                Jika bahan sebelumnya hanya tercatat sebagai stok awal, laba
                ditandai Belum lengkap sampai tersedia catatan biaya yang benar;
                tidak dianggap modal Rp0.
              </p>
            </details>
          )}
          <details>
            <summary>Untuk apa Alokasikan setoran?</summary>
            <p>
              Alokasi menghubungkan uang yang sudah diterima dengan tagihan
              lapak. Contoh tagihan Rp100.000 dibayar Rp100.000: kas bertambah
              sekali dan sisa tagihan menjadi nol. Alokasi tidak memotong kas
              atau membayar tanggungan. Setoran baru otomatis dialokasikan;
              tombol manual membantu catatan lama yang belum terhubung. Potongan
              Mama Titik Rp50.000 dicatat terpisah.
            </p>
          </details>
          <details>
            <summary>Apa itu lot produk?</summary>
            <p>
              Lot adalah kelompok hasil produksi yang bisa ditelusuri dari
              produksi, pengiriman hingga retur. Pilih lot yang masih memiliki
              stok siap dan belum melewati batas layak jual. Produksi baru cukup
              mencatat jumlah; Anda tidak perlu mengalokasikan biaya per produk.
            </p>
          </details>
          {owner && (
            <details>
              <summary>Bagaimana mencatat tabungan?</summary>
              <p>
                Buka Tabungan, pilih Tambah tabungan, lalu Transfer uang dari
                kas/rekening ke tabungan. Total uang usaha tetap sama. Setiap
                akun memiliki Rincian, Ubah nama/jenis, dan Hapus. Sebelum
                menghapus akun, pindahkan seluruh saldo dan hapus pos yang
                terkait; riwayat tetap tersedia dan akun bisa dipulihkan. Pos
                tabungan opsional hanya menyisihkan uang yang sudah ada.
                Menghapus pos melepas alokasinya tanpa mengurangi kas.{" "}
                <Link href="/finance/savings">Buka Tabungan →</Link>
              </p>
            </details>
          )}
          <details>
            <summary>Bagaimana jika salah mencatat?</summary>
            <p>
              Periksa rincian dan referensi transaksi terlebih dahulu. Transaksi
              yang sudah tersimpan tidak dihapus atau diubah diam-diam. Pemilik
              dapat memakai pembalikan untuk transaksi kas manual/transfer yang
              didukung. Jika koreksi transaksi terkait belum tersedia, minta
              pemilik meninjau; jangan membuat transaksi lawan secara sembarang.
            </p>
          </details>
        </section>
      </div>
    </>
  );
}
