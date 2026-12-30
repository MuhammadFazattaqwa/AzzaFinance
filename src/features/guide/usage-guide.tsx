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
            disiapkan. Periksa satuannya sebelum mencatat stok. Template
            perhitungan belum menambah persediaan atau uang kas.
          </p>
          {owner ? (
            <ol>
              <li>
                Buka <Link href="/settings">Pengaturan → Tambah akun</Link>.
                Buat kas/rekening yang dipakai dan isi saldo awal sesuai uang
                yang benar-benar tersedia. Saldo awal dicatat sekali.
              </li>
              <li>
                Jika bahan sudah tersedia, buka{" "}
                <Link href="/materials">Bahan baku → Stok awal bahan</Link>. Isi
                jumlah dan nilai biaya sebenarnya sebelum bahan pernah
                dibeli/dipakai di aplikasi.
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
            Stok awal untuk bahan yang sudah ada saat mulai mencatat. Pembelian
            untuk bahan yang baru dibeli. Jangan mencatat bahan yang sama
            melalui kedua formulir. Jika belum ada stok, mulai dari pembelian.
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
              summary="Pembelian menambah stok bahan; pembayaran tunai mengurangi kas."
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
                  Tambahkan bahan, jumlah dalam satuan stok, dan{" "}
                  <strong>total biaya baris</strong>. Contoh: 150 unit × Rp1.250
                  → isi jumlah 150 dan total biaya Rp187.500.
                </li>
                <li>
                  Jika belum dibayar, centang{" "}
                  <strong>Pembelian kredit / belum dibayar</strong>. Kas belum
                  berkurang.
                </li>
                <li>
                  Klik <strong>Cek ulang → Simpan</strong>, lalu periksa stok
                  bahan bertambah.
                </li>
              </ol>
              <p className="guide-note">
                Dari kalkulator, tombol <strong>Gunakan untuk pembelian</strong>{" "}
                memakai angka yang sedang Anda edit. Periksa jumlah yang
                benar-benar dibeli hari ini, hapus baris yang tidak dibeli, dan
                sesuaikan biaya aktual. Jumlah 30 siklus bulanan tidak
                menggandakan pembelian. Stok lama tetap ada; pembelian baru
                menambah persediaan.
              </p>
              <p className="guide-note">
                Harga acuan adalah patokan. Nilai persediaan mengikuti biaya
                pembelian aktual. Pembelian yang sudah tercatat di sini tidak
                perlu dicatat ulang sebagai pengeluaran manual.
              </p>
            </GuideStep>
            <GuideStep
              id="produksi"
              number={2}
              title="Catat hasil produksi"
              summary="Bahan terpakai berkurang dan stok produk siap kirim bertambah."
              href="/production"
              action="Buka Produksi"
            >
              <ol>
                <li>
                  Pilih <strong>Tambah produksi</strong>. Isi tanggal dan jumlah
                  setiap bahan yang benar-benar dipakai untuk batch ini.
                </li>
                <li>
                  Tambahkan jenis produk hasil, jumlah aktual, serta tanggal{" "}
                  <strong>Layak jual sampai</strong>.
                </li>
                <li>
                  Isi <strong>Alokasi total biaya SKU</strong>: total biaya
                  untuk seluruh jumlah produk pada baris tersebut. Jumlah
                  alokasi semua produk harus sama dengan biaya bahan terpakai
                  ditambah biaya langsung batch.
                </li>
                <li>
                  Biaya langsung tambahan diisi hanya untuk biaya tambahan yang
                  dibayar sekarang. Biaya bahan yang sudah masuk pemakaian tidak
                  ditambahkan lagi. Jika biaya belum pasti, tandai sebagai
                  estimasi.
                </li>
                <li>
                  Klik <strong>Cek ulang → Simpan</strong>. Lihat hasilnya pada{" "}
                  <strong>Lot & stok siap</strong>.
                </li>
              </ol>
              <p className="guide-example">
                Contoh biaya per produk: membuat 300 Tahu Bakso dengan total
                biaya Rp300.000 → alokasi Rp300.000, biaya per biji Rp1.000. Ini
                contoh cara mengisi, bukan penetapan biaya usaha Anda.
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
              <ol>
                <li>
                  Pilih <strong>Buat pengiriman</strong>, isi tanggal kirim dan
                  lapak tujuan.
                </li>
                <li>
                  Pilih <strong>Produk & lot</strong> lalu isi jumlah kirim.
                  Tambahkan baris untuk jenis produk lain.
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
                  Untuk retur layak, periksa kondisi barang dan centang{" "}
                  <strong>
                    Retur sudah diperiksa dan layak dijual kembali
                  </strong>
                  . Barang yang sudah lewat batas layak jual tidak dapat masuk
                  stok siap.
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
                <strong>Catat setoran saja</strong>, lalu{" "}
                <strong>Alokasikan setoran</strong> ke tagihan lapak. Setoran
                yang sudah diisi saat rekonsiliasi cukup dicatat sekali.
              </p>
              <p className="guide-note">
                Mama Titik: isi setoran sebesar uang neto yang diterima, lalu
                gunakan potongan tanggungan pada formulir yang sama. Potongan
                tidak dicatat lagi sebagai pengeluaran kas terpisah.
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
                  usaha di <Link href="/reports">Laporan</Link>. Laba bisa masih
                  sementara jika laporan lapak atau biaya belum lengkap.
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
            <summary>Bagaimana memperbaiki stok awal bahan yang salah?</summary>
            <p>
              Pemilik membuka Bahan baku → Riwayat pergerakan stok → Koreksi
              pada catatan pembukaan. Isi jumlah stok yang benar, total nilai
              stok yang benar, tanggal dan alasan, lalu Cek ulang → Simpan.
              Catatan awal tetap tersimpan; saldo persediaan diperbarui dengan
              koreksi terpisah. Jika bahan sudah dibeli lagi, dipakai produksi,
              atau periode awal dikunci, koreksi ini tidak tersedia agar biaya
              yang sudah tercatat tetap utuh.
            </p>
          </details>
          <details>
            <summary>Apa yang diisi pada Keterangan stok awal?</summary>
            <p>
              Isi catatan asal stok dan dasar jumlah/nilainya. Contoh: “Sisa
              Tahu Putih yang sudah tersedia sebelum mulai memakai aplikasi,
              sesuai hitungan fisik dan nota pembelian.” Kolom ini menjadi
              pengingat saat catatan diperiksa kembali.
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
          <details>
            <summary>Apa itu lot dan biaya SKU?</summary>
            <p>
              Lot adalah kelompok hasil produksi dengan biaya dan batas layak
              jual yang sama. SKU adalah jenis produk. Alokasi total biaya SKU
              berarti biaya produksi total untuk seluruh jumlah satu jenis
              produk, bukan harga jual atau biaya per biji. Biaya bersama dibagi
              berdasarkan pemakaian yang dapat dipertanggungjawabkan.
            </p>
          </details>
          {owner && (
            <details>
              <summary>Bagaimana mencatat tabungan?</summary>
              <p>
                Siapkan akun tabungan riil di Pengaturan, lalu gunakan transfer
                pada menu Transaksi jika memindahkan uang dari kas/rekening ke
                tabungan. Total uang usaha tetap sama. Pos virtual hanya membagi
                tujuan penggunaan uang yang sudah ada.{" "}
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
