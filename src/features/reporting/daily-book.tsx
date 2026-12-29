import Link from "next/link";
import { Download, ClipboardCheck } from "lucide-react";
import type { State } from "@/lib/domain/types";
import { dailyBook, type BookFilter } from "./daily-book-service";
import { PageHeader } from "@/components/data/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { CommandButton } from "@/components/forms/command-form";
import { rupiah, number, dateLabel } from "@/lib/formatting";

export function DailyBook({
  state: s,
  filter: f,
  page = 1,
}: {
  state: State;
  filter: BookFilter;
  page?: number;
}) {
  const book = dailyBook(s, f),
    pages = Math.max(1, Math.ceil(book.rows.length / 20)),
    current = Math.min(pages, Math.max(1, Math.trunc(page) || 1)),
    rows = book.rows.slice((current - 1) * 20, current * 20);
  const query = new URLSearchParams({
    view: "daily-book",
    date: f.date,
    received: f.received,
    q: f.q,
    ...(f.outlet ? { outlet: f.outlet } : {}),
  });
  const pageLink = (page: number) => `/daily-book?${query}&page=${page}`;
  function action(row: (typeof rows)[number]) {
    const delivery = row.deliveries.find((d) =>
      d.lines.some((l) => l.qty > l.sold + l.returned + l.damaged),
    );
    return (
      <div className="row-actions">
        {delivery ? (
          <CommandButton
            kind="reconcile"
            state={s}
            label="Retur & setoran"
            variant="ghost"
            small
            initial={{
              deliveryId: delivery.id,
              salesDate: delivery.date,
              receiptDate: f.received,
            }}
          />
        ) : (
          <CommandButton
            kind="receipt"
            state={s}
            label="Catat setoran"
            variant="ghost"
            small
            initial={{ outletId: row.id, date: f.received }}
          />
        )}
        <Link href={`/outlets/${row.id}`} className="text-link">
          Rincian toko →
        </Link>
      </div>
    );
  }
  return (
    <>
      <PageHeader
        title="Buku toko harian"
        description="Barang per jenis, retur barang, nilai terjual, dan uang setoran yang tercatat."
      >
        <CommandButton kind="delivery" state={s} label="Buat pengiriman" />
      </PageHeader>
      <div className="module-content">
        <form className="book-filter" action="/daily-book">
          <label className="form-field">
            <span>Tanggal kirim barang</span>
            <input type="date" name="date" required defaultValue={f.date} />
          </label>
          <label className="form-field">
            <span>Tanggal uang diterima</span>
            <input
              type="date"
              name="received"
              required
              defaultValue={f.received}
            />
          </label>
          <label className="form-field">
            <span>Toko</span>
            <select name="outlet" defaultValue={f.outlet ?? ""}>
              <option value="">Semua toko</option>
              {s.outlets.map((o) => (
                <option value={o.id} key={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Cari nama toko</span>
            <input
              type="search"
              name="q"
              defaultValue={f.q}
              placeholder="Nama toko…"
            />
          </label>
          <button className="button button-primary" type="submit">
            Tampilkan
          </button>
          <a className="button button-secondary" href={`/api/reports?${query}`}>
            <Download size={16} />
            Ekspor buku CSV
          </a>
        </form>
        <div className="summary-grid book-metrics">
          <div className="summary-card">
            <small>
              Nilai terjual terkonfirmasi · kirim {dateLabel(f.date)}
            </small>
            <strong>{rupiah(book.revenue)}</strong>
          </div>
          <div className="summary-card">
            <small>Uang setoran diterima · {dateLabel(f.received)}</small>
            <strong>{rupiah(book.received)}</strong>
          </div>
          <div className="summary-card">
            <small>Piutang kiriman ini · saldo saat ini</small>
            <strong>{rupiah(book.receivable)}</strong>
          </div>
        </div>
        <div className="info-banner">
          <ClipboardCheck size={19} />
          <span>
            <strong>Format barang: kirim − retur</strong>Contoh 50 − 1 berarti
            50 dikirim dan 1 barang retur. Jumlah terjual hanya dihitung setelah
            laporan barang lengkap dikonfirmasi; barang rusak dan sisa di toko
            tetap dicatat terpisah. Kolom uang “Kembali” tidak digunakan.
          </span>
        </div>
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Rekap jumlah per jenis</h2>
              <p className="subtle">
                Satuan berbeda tidak dijumlah menjadi satu angka.
              </p>
            </div>
            <Link className="text-link" href="/production/calculator">
              Kalkulator produksi →
            </Link>
          </div>
          {book.products.length ? (
            <div
              className="table-scroll"
              role="region"
              aria-label="Rekap barang per jenis"
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    <th>Jenis barang</th>
                    <th>Dikirim</th>
                    <th>Terjual</th>
                    <th>Retur barang</th>
                    <th>Rusak</th>
                    <th>Sisa di toko</th>
                    <th>Omzet terkonfirmasi</th>
                  </tr>
                </thead>
                <tbody>
                  {book.products.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        <small className="cell-sub">{p.unit}</small>
                      </td>
                      <td>{number(p.sent)}</td>
                      <td>{number(p.sold)}</td>
                      <td>{number(p.returned)}</td>
                      <td>{number(p.damaged)}</td>
                      <td>{number(p.remaining)}</td>
                      <td className="money">{rupiah(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">
              Belum ada pengiriman barang pada tanggal ini.
            </p>
          )}
        </section>
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Rincian toko & penghasilan</h2>
              <p className="subtle">
                {book.rows.length} toko · {book.pending} laporan barang belum
                lengkap
              </p>
            </div>
          </div>
          {rows.length ? (
            <>
              <div
                className="table-scroll book-desktop"
                role="region"
                aria-label="Buku toko dan setoran"
                tabIndex={0}
              >
                <table className="book-table">
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Nama toko</th>
                      {book.products.map((p) => (
                        <th key={p.id}>
                          {p.name}
                          <small className="cell-sub">
                            Kirim − retur · {p.unit}
                          </small>
                        </th>
                      ))}
                      <th>Omzet terkonfirmasi</th>
                      <th>Uang setoran</th>
                      <th>Potongan tanggungan · nonkas</th>
                      <th>Piutang kiriman</th>
                      <th>Status barang</th>
                      <th>Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={row.id}>
                        <td>{(current - 1) * 20 + i + 1}</td>
                        <td>
                          <Link
                            className="table-action"
                            href={`/outlets/${row.id}`}
                          >
                            {row.name}
                          </Link>
                        </td>
                        {book.products.map((p) => {
                          const item = row.items.find(
                            (i) => i.productId === p.id,
                          );
                          return (
                            <td key={p.id}>
                              {item ? (
                                <div className="book-item">
                                  <strong>
                                    {number(item.sent)} −{" "}
                                    {number(item.returned)}
                                  </strong>
                                  <small>
                                    Terjual {number(item.sold)} · Rusak{" "}
                                    {number(item.damaged)}
                                  </small>
                                  <small>
                                    Sisa di toko {number(item.remaining)}
                                  </small>
                                  <span className="money">
                                    {rupiah(item.revenue)}
                                  </span>
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                          );
                        })}
                        <td className="money">{rupiah(row.revenue)}</td>
                        <td className="money">
                          {rupiah(row.received)}
                          {row.unallocated > 0 && (
                            <small className="cell-sub">
                              Belum dialokasikan {rupiah(row.unallocated)}
                            </small>
                          )}
                        </td>
                        <td className="money">{rupiah(row.deducted)}</td>
                        <td className="money">{rupiah(row.receivable)}</td>
                        <td>
                          <StatusBadge tone={row.open ? "warning" : "success"}>
                            {row.open
                              ? "Belum lengkap"
                              : row.deliveries.length
                                ? "Lengkap"
                                : "Tanpa kiriman"}
                          </StatusBadge>
                        </td>
                        <td>{action(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th colSpan={book.products.length + 2}>
                        Jumlah untuk semua toko terfilter
                      </th>
                      <td className="money">
                        <strong>{rupiah(book.revenue)}</strong>
                      </td>
                      <td className="money">
                        <strong>{rupiah(book.received)}</strong>
                      </td>
                      <td className="money">
                        <strong>{rupiah(book.deducted)}</strong>
                      </td>
                      <td className="money">
                        <strong>{rupiah(book.receivable)}</strong>
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="book-mobile">
                {rows.map((row) => (
                  <article className="book-outlet" key={row.id}>
                    <div className="book-outlet-heading">
                      <Link href={`/outlets/${row.id}`}>
                        <h3>{row.name}</h3>
                      </Link>
                      <StatusBadge tone={row.open ? "warning" : "success"}>
                        {row.open
                          ? "Belum lengkap"
                          : row.deliveries.length
                            ? "Lengkap"
                            : "Tanpa kiriman"}
                      </StatusBadge>
                    </div>
                    {row.items.map((item) => (
                      <div key={item.productId} className="book-mobile-item">
                        <div>
                          <strong>{item.name}</strong>
                          <span>
                            {number(item.sent)} dikirim −{" "}
                            {number(item.returned)} retur · {item.unit}
                          </span>
                          <small>
                            Terjual {number(item.sold)} · Rusak{" "}
                            {number(item.damaged)} · Sisa{" "}
                            {number(item.remaining)}
                          </small>
                        </div>
                        <strong>{rupiah(item.revenue)}</strong>
                      </div>
                    ))}
                    <dl className="book-cash">
                      <div>
                        <dt>Omzet terkonfirmasi</dt>
                        <dd>{rupiah(row.revenue)}</dd>
                      </div>
                      <div>
                        <dt>Uang setoran</dt>
                        <dd>{rupiah(row.received)}</dd>
                      </div>
                      <div>
                        <dt>Potongan tanggungan · nonkas</dt>
                        <dd>{rupiah(row.deducted)}</dd>
                      </div>
                      <div>
                        <dt>Piutang kiriman ini</dt>
                        <dd>{rupiah(row.receivable)}</dd>
                      </div>
                    </dl>
                    {action(row)}
                  </article>
                ))}
              </div>
              <div className="table-footer">
                <span>
                  {(current - 1) * 20 + 1}–
                  {Math.min(current * 20, book.rows.length)} dari{" "}
                  {book.rows.length} toko
                </span>
                <div>
                  {current > 1 && (
                    <Link
                      className="button button-secondary"
                      href={pageLink(current - 1)}
                    >
                      Sebelumnya
                    </Link>
                  )}
                  {current < pages && (
                    <Link
                      className="button button-secondary"
                      href={pageLink(current + 1)}
                    >
                      Berikutnya
                    </Link>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state">
              Belum ada pengiriman atau setoran untuk tanggal dan toko yang
              dipilih.
            </div>
          )}
        </section>
        <p className="inline-note">
          Setoran ditampilkan satu kali per toko pada tanggal uang diterima,
          termasuk pembayaran tagihan lama. Piutang kiriman ini dihitung dari
          penjualan kiriman terpilih dikurangi alokasi pembayaran sampai saat
          ini. Setoran dan omzet memakai tanggal berbeda; selisih keduanya tidak
          otomatis menjadi piutang baru atau laba.
        </p>
      </div>
    </>
  );
}
