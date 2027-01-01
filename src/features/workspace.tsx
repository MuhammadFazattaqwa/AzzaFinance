import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Wallet,
  ShieldCheck,
  Landmark,
  CircleAlert,
  ClipboardList,
} from "lucide-react";
import type { State, Role } from "@/lib/domain/types";
import { cashCategory } from "@/lib/domain/cash-category";
import {
  balance,
  reserved,
  outletDue,
  saleDue,
  receiptFree,
  receiptNet,
  receiptDeducted,
  sum,
  remainingQty,
  deliveryStatus,
  priority,
  debtBalance,
} from "@/lib/domain/finance";
import { collections } from "@/lib/domain/types";
import { rupiah, number, dateLabel, today, addDays } from "@/lib/formatting";
import { PageHeader } from "@/components/data/page-header";
import {
  DataTable,
  type TableRow,
  type TableColumn,
} from "@/components/data/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { CommandButton } from "@/components/forms/command-form";
import { DateFilter } from "./reporting/dashboard";
import {
  applicableFilter,
  report,
  type ReportFilter,
  privateReport,
  reportView,
} from "./reporting/service";
import { RecurringReport } from "./reporting/recurring-report-page";
import { salesReportRows } from "./reporting/sales-report";
import { BusinessDayPage } from "./reporting/business-day-page";
import { DailyBook } from "./reporting/daily-book";
import { bookFilterSchema } from "./reporting/daily-book-service";
import { EstimateEditor } from "./production/estimate-editor";
import {
  productionStockCorrection,
  productionStockCorrectionInput,
} from "./production/stock-correction";
import { MaterialPurchases } from "./materials/material-purchases";
import { LegacyMaterialHistory } from "./materials/legacy-material-history";
import { materialPurchaseDate } from "./materials/daily-purchases";
import { SavedTemplatePurchase } from "./materials/template-purchase-button";
import {
  openingMaterialCorrection,
  openingCorrectionInput,
} from "./materials/opening-correction";
import { RecurringPage } from "./recurring/recurring-page";
import { SavingsPage, SavingsDetail } from "./savings/savings-page";
import { recurringBudget } from "./recurring/schedule";
import { receiptDeductionCorrectionInput } from "./settlements/outlet-deduction";
import { z } from "zod";
import { productStock, lotStock } from "@/lib/domain/product-stock";
import { legacyReturnRecoveryInput } from "./settlements/legacy-returns";
import {
  deliveryEditInput,
  deliveryEditability,
} from "./distribution/correction";
import { ProductionTargetPreview } from "./production/target-preview";
import {
  OrdersPage,
  OrderDetail,
  DistributionTabs,
} from "./orders/orders-page";
const titles: Record<string, [string, string, string, string]> = {
  products: [
    "Produk",
    "Katalog, satuan jual, dan harga setoran default.",
    "product",
    "Tambah produk",
  ],
  materials: [
    "Belanja bahan baku",
    "Catat pembelian per tanggal tanpa menghitung sisa persediaan.",
    "purchase",
    "Catat pembelian",
  ],
  production: [
    "Produksi",
    "Tentukan target stok siap; retur layak mengurangi jumlah produksi baru.",
    "production",
    "Tambah produksi",
  ],
  outlets: [
    "Lapak & toko",
    "Kelola konsinyasi, kesepakatan setoran, dan piutang lapak.",
    "outlet",
    "Tambah lapak",
  ],
  distribution: [
    "Distribusi",
    "Pantau barang yang dititipkan tanpa menganggapnya sebagai penjualan.",
    "delivery",
    "Buat pengiriman",
  ],
  settlements: [
    "Setoran & retur",
    "Rekonsiliasi barang dan uang dengan tanggal yang terpisah.",
    "reconcile",
    "Rekonsiliasi",
  ],
  sales: [
    "Penjualan langsung",
    "Penjualan sederhana dari lot yang tersedia, tunai atau sebagian piutang.",
    "directSale",
    "Catat penjualan",
  ],
  "finance/transactions": [
    "Transaksi",
    "Ledger kas terposting dengan tautan ke sumber pencatatan.",
    "cash",
    "Catat transaksi",
  ],
  "finance/debts": [
    "Utang",
    "Kewajiban pokok, bunga, biaya, dan riwayat pembayaran.",
    "debt",
    "Tambah utang",
  ],
  "finance/debts/priority": [
    "Prioritas pembayaran",
    "Saran berdasarkan kas aktual, kewajiban minimum, dan risiko terdokumentasi.",
    "priority",
    "Simpan hasil perhitungan",
  ],
  reports: [
    "Laporan",
    "Telusuri penjualan, biaya, kas, dan sumber transaksi sesuai periode.",
    "",
    "",
  ],
  settings: [
    "Pengaturan",
    "Akun, saldo pembukaan, konfigurasi usaha, periode, dan jejak audit.",
    "rules",
    "Ubah aturan & profil",
  ],
};
const money = (n: number) => <span className="money">{rupiah(n)}</span>;
const source = (id: string, label = "Lihat rincian") => (
  <Link className="table-action" href={`/records/${id}`}>
    {label} →
  </Link>
);
const ref = (s: State, id: string) =>
  s.products.find((p) => p.id === id)?.name ?? "Saldo awal";
export function Workspace({
  state: s,
  path,
  query,
  filter,
  role,
  actualCash,
}: {
  state: State;
  path: string;
  query: Record<string, string | undefined>;
  filter: ReportFilter;
  role: Role;
  actualCash: number;
}) {
  if (path === "daily-book") {
    const parsed = bookFilterSchema.safeParse({
      date: query.date ?? addDays(today(), -1),
      received: query.received ?? today(),
      outlet: query.outlet || undefined,
      q: query.q ?? "",
    });
    if (!parsed.success)
      return (
        <div className="alert alert-danger" role="alert">
          Tanggal atau filter toko tidak valid.{" "}
          <Link href="/daily-book">Atur ulang</Link>
        </div>
      );
    return (
      <DailyBook
        state={s}
        filter={parsed.data}
        page={Number(query.page) || 1}
      />
    );
  }
  if (path === "production/calculator")
    return (
      <>
        <PageHeader
          title="Kalkulator produksi"
          description="Hitung potensi omzet, pembelian, biaya bahan terpakai, dan surplus simulasi."
        />
        <EstimateEditor
          purchaseState={s}
          saved={s.drafts.filter(
            (d) => d.kind === "productionEstimate" && d.status === "draft",
          )}
        />
      </>
    );
  if (
    (role !== "owner" &&
      [
        "finance/savings",
        "finance/debts",
        "finance/debts/priority",
        "finance/recurring",
        "settings",
      ].some((p) => path === p || path.startsWith(p + "/"))) ||
    (role !== "owner" && path === "reports" && privateReport(query.view ?? ""))
  )
    return (
      <div className="empty-state">
        <ShieldCheck size={30} />
        <h1>Akses khusus pemilik</h1>
        <p>
          Halaman ini berisi pengaturan atau informasi keuangan yang dibatasi.
        </p>
        <Link href="/">Kembali ke dashboard</Link>
      </div>
    );
  if (path.startsWith("records/"))
    return <RecordDetail state={s} id={path.split("/")[1]} role={role} />;
  if (path === "finance/savings")
    return <SavingsPage state={s} query={query} />;
  const savingsDetail = path.match(
    /^finance\/savings\/(accounts|pockets)\/([^/]+)$/,
  );
  if (savingsDetail)
    return (
      <SavingsDetail
        state={s}
        kind={savingsDetail[1] as "accounts" | "pockets"}
        id={savingsDetail[2]}
        query={query}
      />
    );
  if (path === "finance/recurring") {
    const date = z.iso.date().safeParse(query.date ?? today());
    if (!date.success)
      return (
        <div className="alert alert-danger">
          Tanggal tinjauan tidak valid.{" "}
          <Link href="/finance/recurring">Atur ulang</Link>
        </div>
      );
    return <RecurringPage state={s} date={date.data} />;
  }
  if (path === "distribution" && query.tab === "orders")
    return <OrdersPage state={s} query={query} />;
  const detail = path.match(
    /^(outlets|distribution|production|finance\/debts)\/([^/]+)$/,
  );
  if (detail && detail[2] !== "priority")
    return <RecordDetail state={s} id={detail[2]} role={role} />;
  const config = titles[path];
  if (!config) notFound();
  if (path === "sales" && !s.directSales)
    return (
      <div className="empty-state">
        <h1>Penjualan langsung belum diaktifkan</h1>
        <p>Pemilik dapat mengaktifkan fitur ini melalui pengaturan.</p>
      </div>
    );
  const [title, description, kind, label] = config;
  const btn = (
    kind: string,
    label: string,
    initial: Record<string, unknown> = {},
    variant: "default" | "secondary" | "ghost" | "destructive" = "secondary",
  ) => (
    <CommandButton
      kind={kind}
      state={s}
      label={label}
      initial={initial}
      variant={variant}
    />
  );
  const table = (
    title: string,
    columns: TableColumn[],
    rows: TableRow[],
    searchable = true,
  ) => (
    <DataTable
      title={title}
      columns={columns}
      rows={rows}
      path={`/${path}`}
      query={query}
      searchable={searchable}
    />
  );
  const row = (
    id: string,
    cells: React.ReactNode[],
    search?: string,
  ): TableRow => ({ id, cells, search });
  const r = report(s, filter);
  let content: React.ReactNode;
  switch (path) {
    case "products":
      content = (
        <>
          {table(
            "Katalog produk",
            [
              "Produk",
              "Satuan",
              "Harga default",
              "Stok siap",
              "Status",
              "Tindakan",
            ],
            s.products.map((p) =>
              row(
                p.id,
                [
                  <strong key="n">{p.name}</strong>,
                  p.unit,
                  money(p.price),
                  `${productStock(s, p.id, today()).available} ${p.unit}`,
                  <StatusBadge key="s" tone={p.active ? "success" : "neutral"}>
                    {p.active ? "Aktif" : "Nonaktif"}
                  </StatusBadge>,
                  btn("product", "Ubah", p, "ghost"),
                ],
                p.name,
              ),
            ),
          )}
          <p className="inline-note">
            Harga khusus tiap lapak diatur melalui halaman lapak. Transaksi
            historis mempertahankan harga snapshot.
          </p>
        </>
      );
      break;
    case "materials":
      content = (
        <>
          <div className="section-actions">
            {btn("material", "Tambah bahan")}
            <SavedTemplatePurchase
              state={s}
              date={materialPurchaseDate(query.date)}
            />
          </div>
          <MaterialPurchases state={s} query={query} />
          {table(
            `Riwayat pembelian · ${dateLabel(materialPurchaseDate(query.date))}`,
            [
              "Tanggal",
              "Bahan & jumlah",
              { label: "Total", align: "right" },
              "Pembayaran",
              "Sumber",
            ],
            [...s.purchases]
              .filter((p) => p.date === materialPurchaseDate(query.date))
              .reverse()
              .map((p) =>
                row(
                  p.id,
                  [
                    <span key="date">
                      {dateLabel(p.date)}
                      <small className="cell-sub">#{p.id.slice(0, 8)}</small>
                    </span>,
                    <div className="item-lines" key="lines">
                      {p.lines.map((l, i) => (
                        <span key={i}>
                          {s.materials.find((m) => m.id === l.materialId)?.name}
                          : {number(l.qty)}{" "}
                          {s.materials.find((m) => m.id === l.materialId)?.unit}
                        </span>
                      ))}
                    </div>,
                    money(p.total),
                    <StatusBadge
                      key="s"
                      tone={p.credit ? "warning" : "success"}
                    >
                      {p.credit ? "Kredit" : "Tunai"}
                    </StatusBadge>,
                    source(p.id),
                  ],
                  `${p.id} ${p.date} ${p.lines.map((line) => s.materials.find((material) => material.id === line.materialId)?.name ?? "").join(" ")}`,
                ),
              ),
          )}
          <LegacyMaterialHistory state={s} />
        </>
      );
      break;
    case "production":
      content = (
        <>
          <div className="section-actions">
            {role === "owner" && btn("openingStock", "Stok awal produk")}
            <Link
              href="/production/calculator"
              className="button button-secondary"
            >
              Kalkulator & contoh produksi →
            </Link>
            <Link href="/daily-book" className="button button-secondary">
              Buku toko harian →
            </Link>
          </div>
          {table(
            "Hasil produksi",
            ["Tanggal / batch", "Hasil produk", "Sumber"],
            [...s.batches].reverse().map((b) =>
              row(
                b.id,
                [
                  <span key="d">
                    {dateLabel(b.date)}
                    <small className="cell-sub">#{b.id.slice(0, 8)}</small>
                  </span>,
                  <div key="l" className="item-lines">
                    {s.lots
                      .filter((l) => l.batchId === b.id)
                      .map((l) => (
                        <span key={l.id}>
                          {ref(s, l.productId)} · {l.qty}{" "}
                          {s.products.find((p) => p.id === l.productId)?.unit}
                        </span>
                      ))}
                  </div>,
                  source(b.id),
                ],
                `${b.note} ${b.id}`,
              ),
            ),
          )}
          {table(
            "Lot & stok siap",
            [
              "Produk / lot",
              "Jumlah hasil",
              "Stok layak siap",
              "Layak sampai",
              "Sumber",
              ...(role === "owner" ? ["Tindakan"] : []),
            ],
            s.lots.map((l) =>
              row(
                l.id,
                [
                  <span key="p">
                    <strong>{ref(s, l.productId)}</strong>
                    <small className="cell-sub">Lot {l.id.slice(0, 8)}</small>
                  </span>,
                  l.qty,
                  <span key="ready">
                    {lotStock(l, today()).available}
                    {l.ready !== lotStock(l, today()).available && (
                      <small className="cell-sub">
                        Fisik {l.ready};{" "}
                        {l.ready - lotStock(l, today()).available} belum
                        tersedia untuk tanggal ini
                      </small>
                    )}
                  </span>,
                  <span key="expiry">
                    Produksi: {dateLabel(l.expiresOn)}
                    {l.returnedStock
                      ?.filter((r) => r.qty > 0)
                      .map((r) => (
                        <small className="cell-sub" key={r.id}>
                          Retur {r.qty}: sampai {dateLabel(r.expiresOn)}
                        </small>
                      ))}
                  </span>,
                  source(l.batchId || l.id),
                  ...(role === "owner"
                    ? [
                        (() => {
                          const initial = productionStockCorrectionInput(
                            s,
                            l.id,
                          );
                          const recovery = legacyReturnRecoveryInput(
                            s,
                            l.id,
                            today(),
                          );
                          return (
                            <div className="row-actions">
                              {recovery &&
                                btn(
                                  "recoverLegacyReturns",
                                  "Pulihkan retur lama",
                                  recovery,
                                  "ghost",
                                )}
                              {initial ? (
                                btn(
                                  "correctProductionStock",
                                  "Ubah jumlah",
                                  initial,
                                  "ghost",
                                )
                              ) : (
                                <span className="subtle">
                                  {productionStockCorrection(s, l.id).reason}
                                </span>
                              )}
                            </div>
                          );
                        })(),
                      ]
                    : []),
                ],
                ref(s, l.productId),
              ),
            ),
          )}
        </>
      );
      break;
    case "outlets":
      content = table(
        "Daftar lapak",
        [
          "Lapak",
          "Kontak / kesepakatan",
          "Pengiriman terbuka",
          "Piutang",
          "Status",
          "Tindakan",
        ],
        s.outlets
          .filter((o) => !o.name.startsWith("Pelanggan:"))
          .map((o) =>
            row(
              o.id,
              [
                <Link
                  className="table-action"
                  key="n"
                  href={`/outlets/${o.id}`}
                >
                  {o.name}
                </Link>,
                <span key="c">
                  {o.contact || "—"}
                  <small className="cell-sub">
                    {o.schedule || "Belum diisi"}
                  </small>
                </span>,
                s.deliveries.filter(
                  (d) =>
                    d.outletId === o.id &&
                    d.lines.some((l) => remainingQty(l) > 0),
                ).length,
                money(outletDue(s, o.id)),
                <StatusBadge key="s" tone={o.active ? "success" : "neutral"}>
                  {o.active ? "Aktif" : "Nonaktif"}
                </StatusBadge>,
                btn("outlet", "Ubah & harga", o, "ghost"),
              ],
              `${o.name} ${o.contact}`,
            ),
          ),
      );
      break;
    case "distribution":
    case "settlements": {
      const status = query.status ?? (path === "settlements" ? "open" : "all");
      const ds = s.deliveries.filter(
        (d) =>
          status === "all" ||
          (status === "open" && deliveryStatus(d) !== "Selesai") ||
          (status === "done" && deliveryStatus(d) === "Selesai") ||
          (status === "unpaid" && outletDue(s, d.outletId) > 0),
      );
      content = (
        <>
          <div className="section-actions">
            {path === "settlements" && (
              <>
                {btn("receipt", "Catat setoran saja")}
                {btn("allocate", "Alokasikan setoran")}
              </>
            )}
            <div className="filter-tabs">
              {[
                ["open", "Perlu rekonsiliasi"],
                ["unpaid", "Belum lunas"],
                ["done", "Selesai"],
                ["all", "Semua"],
              ].map(([v, l]) => (
                <Link
                  className={status === v ? "active" : ""}
                  key={v}
                  href={`/${path}?status=${v}`}
                >
                  {l}
                </Link>
              ))}
            </div>
          </div>
          {role === "owner" && !s.deliveryEditing && (
            <div className="alert alert-info">
              Fitur ubah pengiriman memerlukan pembaruan database migrasi 9.
              Riwayat pengiriman tetap tersimpan.
            </div>
          )}
          {table(
            path === "settlements"
              ? "Pengiriman untuk rekonsiliasi"
              : "Riwayat pengiriman",
            [
              "Tanggal / referensi",
              "Lapak",
              "Barang & sisa di lapak",
              "Potensi pengiriman",
              "Status",
              "Tindakan",
            ],
            [...ds].reverse().map((d) =>
              row(
                d.id,
                [
                  <span key="d">
                    {dateLabel(d.date)}
                    <small className="cell-sub">#{d.id.slice(0, 8)}</small>
                  </span>,
                  <Link key="o" href={`/outlets/${d.outletId}`}>
                    {s.outlets.find((o) => o.id === d.outletId)?.name}
                  </Link>,
                  <div key="l" className="item-lines">
                    {d.lines.map((l) => {
                      const p = s.products.find(
                        (p) =>
                          p.id ===
                          s.lots.find((x) => x.id === l.lotId)?.productId,
                      );
                      return (
                        <span key={l.id}>
                          {p?.name}: {l.qty} {p?.unit} · sisa{" "}
                          <b>{remainingQty(l)}</b>
                        </span>
                      );
                    })}
                  </div>,
                  money(sum(d.lines.map((l) => l.qty * l.price))),
                  <StatusBadge
                    key="s"
                    tone={
                      deliveryStatus(d) === "Selesai" ? "success" : "warning"
                    }
                  >
                    {deliveryStatus(d)}
                  </StatusBadge>,
                  <div key="a" className="row-actions">
                    {role === "owner" &&
                      s.deliveryEditing &&
                      deliveryEditability(s, d.id).eligible &&
                      btn(
                        "deliveryCorrection",
                        "Ubah pengiriman",
                        deliveryEditInput(s, d.id)!,
                        "ghost",
                      )}
                    {d.lines.some((l) => remainingQty(l) > 0)
                      ? btn(
                          "reconcile",
                          "Rekonsiliasi",
                          { deliveryId: d.id, salesDate: d.date },
                          "ghost",
                        )
                      : source(d.id)}
                    <Link
                      href={`/distribution/${d.id}`}
                      aria-label="Rincian pengiriman"
                    >
                      ↗
                    </Link>
                  </div>,
                ],
                `${s.outlets.find((o) => o.id === d.outletId)?.name} ${d.id}`,
              ),
            ),
          )}
          {path === "settlements" &&
            table(
              "Setoran & saldo belum dialokasikan",
              [
                "Diterima",
                "Lapak",
                "Kas diterima",
                "Belum dialokasikan",
                "Tindakan",
              ],
              [...s.receipts].reverse().map((x) =>
                row(
                  x.id,
                  [
                    dateLabel(x.date),
                    s.outlets.find((o) => o.id === x.outletId)?.name,
                    <span key="cash">
                      {money(receiptNet(s, x.id))}
                      {receiptDeducted(s, x.id) > 0 && (
                        <small className="cell-sub">
                          Potongan {rupiah(receiptDeducted(s, x.id))}
                        </small>
                      )}
                    </span>,
                    money(receiptFree(s, x.id)),
                    <div className="row-actions" key="actions">
                      {role === "owner" &&
                        receiptDeductionCorrectionInput(s, x.id) &&
                        btn(
                          "correctReceiptDeduction",
                          "Terapkan potongan",
                          receiptDeductionCorrectionInput(s, x.id)!,
                          "ghost",
                        )}
                      {receiptFree(s, x.id) > 0 ? (
                        btn(
                          "allocate",
                          "Alokasikan",
                          { receiptId: x.id },
                          "ghost",
                        )
                      ) : (
                        <span className="subtle">Sudah dialokasikan</span>
                      )}
                    </div>,
                  ],
                  s.outlets.find((o) => o.id === x.outletId)?.name,
                ),
              ),
            )}
          {path === "settlements" && (
            <p className="inline-note">
              Belum dialokasikan adalah kas yang belum dikaitkan ke tagihan
              penjualan. Setoran baru otomatis dikaitkan ke tagihan lapak;
              alokasi tidak mengurangi kas. Potongan tanggungan dicatat
              terpisah; kas masuk memakai jumlah setelah potongan.
            </p>
          )}
        </>
      );
      break;
    }
    case "sales":
      content = table(
        "Riwayat penjualan langsung",
        [
          "Tanggal",
          "Pelanggan",
          "Produk",
          "Jumlah",
          "Omzet",
          "Piutang",
          "Sumber",
        ],
        [...s.sales]
          .filter(
            (x) =>
              s.operations.find((o) => o.id === x.source)?.type ===
                "directSale" ||
              s.outlets
                .find((o) => o.id === x.outletId)
                ?.name.startsWith("Pelanggan:"),
          )
          .reverse()
          .map((x) =>
            row(
              x.id,
              [
                dateLabel(x.date),
                s.outlets.find((o) => o.id === x.outletId)?.name,
                ref(s, x.productId),
                x.qty,
                money(x.amount),
                money(saleDue(s, x.id)),
                source(x.source),
              ],
              ref(s, x.productId),
            ),
          ),
      );
      break;
    case "finance/transactions":
      content = (
        <>
          <div className="section-actions">
            {btn("transfer", "Transfer internal")}
            {role === "owner" && btn("reverseCash", "Koreksi kas manual")}
            {role === "owner" && btn("cashCategory", "Ubah kategori")}
          </div>
          <AccountSummary state={s} actualCash={actualCash} role={role} />
          <div className="report-toolbar">
            <DateFilter
              filter={filter}
              path="/finance/transactions"
              extra={
                <select
                  aria-label="Filter akun"
                  name="account"
                  defaultValue={filter.accountId ?? ""}
                >
                  <option value="">Semua akun</option>
                  {s.accounts.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              }
            />
            <span className="subtle">
              Masuk {rupiah(r.incoming)} · Keluar {rupiah(r.outgoing)}
            </span>
          </div>
          {table(
            "Ledger kas",
            [
              "Tanggal",
              "Keterangan / kategori",
              "Akun",
              "Masuk",
              "Keluar",
              "Sumber",
            ],
            [...r.ledger].reverse().map((e) =>
              row(
                e.id,
                [
                  dateLabel(e.date),
                  <span key="d">
                    <strong>{e.description}</strong>
                    <small className="cell-sub">
                      {categoryLabel(e.category)}
                    </small>
                  </span>,
                  s.accounts.find((a) => a.id === e.accountId)?.name,
                  e.amount > 0 ? money(e.amount) : "—",
                  e.amount < 0 ? money(-e.amount) : "—",
                  source(e.source),
                ],
                `${e.description} ${categoryLabel(e.category)}`,
              ),
            ),
          )}
        </>
      );
      break;
    case "finance/debts":
      content = (
        <>
          <div className="section-actions">
            <Link
              href="/finance/debts/priority"
              className="button button-secondary"
            >
              Prioritas pembayaran
            </Link>
            <Link href="/finance/recurring" className="button button-secondary">
              Tanggungan rutin
            </Link>
          </div>
          <div className="summary-grid">
            <Summary
              label="Sisa pokok diketahui"
              value={rupiah(sum(s.debts.map((d) => d.principal)))}
            />
            <Summary
              label="Bunga / biaya terutang"
              value={rupiah(sum(s.debts.map((d) => d.interest + d.fees)))}
            />
            <Summary
              label="Minimum dalam horizon"
              value={rupiah(priority(s, today()).minimum)}
            />
          </div>
          {s.debts.some(
            (d) => d.balanceKnown === false && d.status !== "settled",
          ) && (
            <p className="inline-note">
              {
                s.debts.filter(
                  (d) => d.balanceKnown === false && d.status !== "settled",
                ).length
              }{" "}
              saldo utang belum diisi. Pembayaran tetap tercatat pada jadwal
              terkait.
            </p>
          )}
          {table(
            "Daftar kewajiban",
            [
              "Kreditur",
              "Sisa pokok",
              "Bunga / biaya",
              "Minimum",
              "Jatuh tempo",
              "Tindakan",
            ],
            s.debts.map((d) =>
              row(
                d.id,
                [
                  <Link
                    key="n"
                    className="table-action"
                    href={`/finance/debts/${d.id}`}
                  >
                    {d.creditor}
                  </Link>,
                  d.balanceKnown === false ? "Belum diisi" : money(d.principal),
                  d.balanceKnown === false ? "—" : money(d.interest + d.fees),
                  money(
                    priority(s, today()).rows.find((r) => r.id === d.id)
                      ?.minimum ?? 0,
                  ),
                  <span
                    key="date"
                    className={
                      d.dueDate && d.dueDate < today() ? "text-danger" : ""
                    }
                  >
                    {dateLabel(d.dueDate)}
                  </span>,
                  d.status === "settled" ||
                  (d.balanceKnown !== false && debtBalance(d) === 0) ? (
                    <StatusBadge key="l" tone="success">
                      Lunas
                    </StatusBadge>
                  ) : (
                    btn("debtPayment", "Bayar", { debtId: d.id }, "secondary")
                  ),
                ],
                d.creditor,
              ),
            ),
          )}
          {table(
            "Riwayat pembayaran",
            [
              "Tanggal",
              "Kreditur",
              "Pokok",
              "Bunga",
              "Biaya",
              "Total",
              "Sumber",
            ],
            [...s.debtPayments]
              .reverse()
              .map((p) =>
                row(p.id, [
                  dateLabel(p.date),
                  s.debts.find((d) => d.id === p.debtId)?.creditor,
                  p.allocation === "pending"
                    ? "Belum dirinci"
                    : money(p.principal),
                  money(p.interest),
                  money(p.fees),
                  money(p.amount),
                  source(p.source ?? p.id),
                ]),
              ),
          )}
        </>
      );
      break;
    case "finance/debts/priority": {
      const p = priority(s, today());
      content = (
        <>
          <div className="summary-grid">
            <Summary label="Kas untuk utang" value={rupiah(p.budget)} />
            <Summary
              label={`Minimum · ${s.rules.horizon} hari`}
              value={rupiah(p.minimum)}
            />
            <Summary
              label="Kekurangan minimum"
              value={rupiah(p.shortfall)}
              danger={p.shortfall > 0}
            />
          </div>
          {(p.shortfall > 0 || p.operatingShortfall > 0) && (
            <div className="alert alert-danger">
              <CircleAlert size={20} />
              <span>
                <strong>Dana belum mencukupi. Perlu tinjauan pemilik.</strong>{" "}
                Kekurangan operasi {rupiah(p.operatingShortfall)}; kekurangan
                minimum utang {rupiah(p.shortfall)}. Saran ini tidak menjalankan
                pembayaran.
              </span>
            </div>
          )}
          <Budget state={s} />
          {table(
            "Urutan & saran pembayaran",
            [
              "Kewajiban / alasan",
              "Tier",
              "Minimum",
              "Skor / kelengkapan",
              "Saran (simulasi)",
              "Belum tertutup",
              "Tindakan",
            ],
            p.rows.map((d) =>
              row(
                d.id,
                [
                  <div className="priority-reasons" key="n">
                    <Link href={`/finance/debts/${d.id}`}>
                      <strong>{d.creditor}</strong>
                    </Link>
                    <small>{d.reasons.join(" · ")}</small>
                  </div>,
                  <StatusBadge
                    key="t"
                    tone={d.tier === 0 ? "danger" : "neutral"}
                  >
                    {d.tier === 0
                      ? "Wajib / kritis"
                      : d.tier === 1
                        ? "Terjadwal"
                        : "Fleksibel"}
                  </StatusBadge>,
                  money(d.minimum),
                  <span key="s">
                    <strong>
                      {number(d.score)}
                      {d.missing.length ? `–${number(d.maxScore)}` : ""} ·{" "}
                      {d.label}
                    </strong>
                    <small className="cell-sub">
                      {d.missing.length
                        ? `Belum diisi: ${d.missing.join(", ")}`
                        : "Semua faktor tersedia"}
                    </small>
                  </span>,
                  money(d.suggested),
                  money(d.shortfall),
                  btn("debtPayment", "Tinjau bayar", { debtId: d.id }, "ghost"),
                ],
                d.creditor,
              ),
            ),
            false,
          )}
          <details className="panel disclosure">
            <summary>Dasar penilaian · aturan versi {s.rules.version}</summary>
            <p>
              Bobot urgensi / operasi / risiko / bunga / komitmen:{" "}
              {s.rules.weights.join(" / ")}% dengan horizon {s.rules.horizon}{" "}
              hari. Tier wajib didahulukan; skor tidak menghapus kewajiban
              minimum. Faktor yang tidak diketahui menghasilkan rentang dan
              status perlu konfirmasi. Setelah minimum cukup, pembayaran
              tambahan hanya disarankan bila diizinkan dan semua faktor
              tersedia.
            </p>
          </details>
          {table(
            "Hasil yang disimpan",
            ["Tanggal", "Aturan", "Anggaran", "Kekurangan", "Sumber"],
            [...s.runs]
              .reverse()
              .map((run) =>
                row(run.id, [
                  dateLabel(run.date),
                  `v${run.rules.version}`,
                  money(run.result.budget),
                  money(run.result.shortfall),
                  source(run.id),
                ]),
              ),
          )}
        </>
      );
      break;
    }
    case "reports":
      content = <Reports state={s} filter={filter} query={query} role={role} />;
      break;
    case "settings":
      content = (
        <>
          <div className="section-actions">
            {btn("account", "Tambah akun")}
            {btn("openingStock", "Stok awal produk")}
            {btn("openingReceivable", "Piutang awal")}
            {btn("period", "Verifikasi / kunci periode")}
          </div>
          <AccountSummary state={s} actualCash={actualCash} />
          <div className="info-banner">
            <ShieldCheck size={20} />
            <span>
              <strong>Kontrol akses pemilik & operator.</strong> Pengelolaan
              anggota riil dilakukan melalui Supabase oleh administrator usaha.
              Operator dibatasi di server dan database; tidak dapat mengubah
              saldo awal, aturan, atau utang.
            </span>
          </div>
          {table(
            "Periode pelaporan",
            ["Tanggal", "Status", "Alasan"],
            s.periods.map((p) =>
              row(p.id, [
                dateLabel(p.date),
                <StatusBadge
                  key="s"
                  tone={p.status === "locked" ? "warning" : "success"}
                >
                  {p.status === "locked" ? "Dikunci" : "Terverifikasi"}
                </StatusBadge>,
                p.reason,
              ]),
            ),
          )}
          {table(
            "Jejak audit",
            ["Waktu WIB", "Pengguna", "Tindakan", "Alasan", "Referensi"],
            [...s.audit].reverse().map((a) =>
              row(
                a.id,
                [
                  new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Jakarta",
                  }).format(new Date(a.timestamp)),
                  a.role === "owner" ? "Pemilik" : "Operator",
                  actionLabel(a.action),
                  a.reason || "—",
                  source(a.source),
                ],
                `${a.action} ${a.reason}`,
              ),
            ),
          )}
        </>
      );
      break;
  }
  return (
    <>
      <PageHeader title={title} description={description}>
        {kind && (
          <CommandButton
            kind={kind}
            state={s}
            label={label}
            initial={
              path === "materials"
                ? { date: materialPurchaseDate(query.date) }
                : undefined
            }
          />
        )}
      </PageHeader>
      <div className="module-content">
        {path === "distribution" && <DistributionTabs />}
        {s.drafts.some(
          (d) =>
            d.status === "draft" &&
            (d.kind === kind ||
              (path === "settlements" &&
                ["receipt", "reconcile"].includes(d.kind))),
        ) && (
          <section className="panel detail-panel">
            <h2>Draf belum diposting</h2>
            <p className="subtle">
              Draf tidak mengubah stok, piutang, atau kas.
            </p>
            <div className="section-actions">
              {s.drafts
                .filter(
                  (d) =>
                    d.status === "draft" &&
                    (d.kind === kind ||
                      (path === "settlements" &&
                        ["receipt", "reconcile"].includes(d.kind))),
                )
                .map((d) => (
                  <CommandButton
                    key={d.id}
                    kind={d.kind}
                    state={s}
                    initial={{ ...d.payload, draftId: d.id }}
                    variant="secondary"
                    label={`Lanjutkan ${actionLabel(d.kind).toLowerCase()} · ${dateLabel(d.date)}`}
                  />
                ))}
            </div>
          </section>
        )}
        {content}
        {path === "settings" && btn("accountPolicy", "Ubah perlindungan akun")}
        {path === "production" &&
          table(
            "Riwayat pergerakan stok",
            [
              "Tanggal",
              "Item / lot",
              "Dari → tujuan",
              { label: "Kuantitas", align: "right" },
              { label: "Nilai pergerakan", align: "right" },
              "Sumber",
            ],
            [...s.movements]
              .filter((m) => m.itemType === "product")
              .reverse()
              .map((m) =>
                row(
                  m.id,
                  [
                    dateLabel(m.date),
                    `${ref(s, m.itemId)} · ${m.lotId.slice(0, 8)}`,
                    `${locationLabel(s, m.from)} → ${locationLabel(s, m.to)}`,
                    `${number(m.qty)} ${s.products.find((i) => i.id === m.itemId)?.unit}`,
                    m.uncosted ? "—" : money(m.cost),
                    <div className="row-actions" key="actions">
                      {source(m.source, "Rincian")}
                    </div>,
                  ],
                  `${m.itemId} ${ref(s, m.itemId)} ${locationLabel(s, m.from)} ${locationLabel(s, m.to)} ${m.date}`,
                ),
              ),
          )}
      </div>
    </>
  );
}
export function categoryLabel(category: string) {
  return (
    (
      {
        opening: "Saldo pembukaan",
        receipt: "Setoran lapak",
        receipt_adjustment: "Koreksi setoran",
        purchase: "Pembelian bahan",
        production: "Biaya langsung produksi",
        transfer: "Transfer internal",
        loan: "Penerimaan pinjaman",
        debt_payment: "Pembayaran kewajiban",
        capital: "Modal pemilik",
        withdrawal: "Penarikan pemilik",
        expense: "Beban operasional",
        other_income: "Pendapatan lain",
        recurring_payment: "Pembayaran tanggungan rutin",
      } as Record<string, string>
    )[category] ?? category
  );
}
export function actionLabel(action: string) {
  return (
    (
      {
        order: "Pesanan tambahan",
        orderCancel: "Pembatalan sisa pesanan",
        holiday: "Hari libur",
        holidayCancel: "Pembatalan hari libur",
        product: "Katalog produk",
        material: "Bahan baku",
        templateMaterials: "Pendaftaran bahan template",
        outlet: "Data lapak",
        account: "Akun / saldo awal",
        openingMaterial: "Stok bahan awal",
        openingStock: "Stok produk awal",
        correctProductionStock: "Koreksi jumlah hasil produksi",
        openingReceivable: "Piutang awal",
        purchase: "Pembelian",
        production: "Produksi",
        material_use: "Pemakaian sejak pengecekan",
        delivery: "Pengiriman",
        deliveryCorrection: "Koreksi pengiriman",
        recoverLegacyReturns: "Pemulihan rincian retur lama",
        reconcile: "Rekonsiliasi",
        receipt: "Setoran",
        allocate: "Alokasi setoran",
        cash: "Transaksi kas",
        transfer: "Transfer",
        pocket: "Alokasi pos",
        debt: "Utang",
        debtPayment: "Pembayaran utang",
        plan: "Rencana",
        cancelPlan: "Pembatalan rencana",
        rules: "Konfigurasi",
        priority: "Perhitungan prioritas",
        period: "Periode",
        reverseCash: "Pembalikan kas",
        cashCategory: "Koreksi kategori pengeluaran",
        directSale: "Penjualan langsung",
        recurringImport: "Ketetapan tanggungan pemilik",
        recurringOwnerSchedule: "Jadwal pembayaran pemilik",
        recurringDebtSync: "Hubungan tanggungan dan utang",
        debtBalanceSet: "Saldo utang dikonfirmasi",
        recurringRule: "Ketetapan tanggungan",
        recurringSettle: "Tanggungan ditandai lunas",
        recurringPay: "Realisasi tanggungan",
        attendance: "Kehadiran Emy",
        draft: "Simpan draf / simulasi",
      } as Record<string, string>
    )[action] ?? action
  );
}
function locationLabel(s: State, location: string) {
  return location.startsWith("outlet:")
    ? (s.outlets.find((o) => o.id === location.slice(7))?.name ?? "Lapak")
    : ((
        {
          warehouse: "Gudang",
          production: "Produksi",
          material_use: "Pemakaian sejak pengecekan",
          stock_correction: "Koreksi stok produk",
          opening: "Pembukaan",
          opening_correction: "Koreksi stok awal",
          supplier: "Pembelian bahan",
          sold: "Terjual",
          loss: "Rusak / hilang",
        } as Record<string, string>
      )[location] ?? location);
}
function Summary({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className={`summary-card ${danger ? "text-danger" : ""}`}>
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}
function AccountSummary({
  state: s,
  actualCash,
  role = "owner",
}: {
  state: State;
  actualCash: number;
  role?: Role;
}) {
  return (
    <div className="accounts-grid">
      <div className="account-card account-total">
        <Wallet size={19} />
        <small>Total kas usaha saat ini</small>
        <strong>{rupiah(actualCash)}</strong>
        <span>Termasuk rekening & tabungan</span>
      </div>
      {s.accounts
        .filter((a) => !a.archived || balance(s, a.id) !== 0)
        .map((a) => (
          <div className="account-card" key={a.id}>
            <Landmark size={18} />
            <small>{a.name}</small>
            <strong>{rupiah(balance(s, a.id))}</strong>
            <span>
              {role !== "owner"
                ? "Alokasi dana dikelola pemilik"
                : a.protected
                  ? "Dana terlindungi"
                  : `Dialokasikan ${rupiah(reserved(s, a.id))}`}
            </span>
          </div>
        ))}
    </div>
  );
}
function Budget({ state: s }: { state: State }) {
  const p = priority(s, today());
  const routine = recurringBudget(s, today(), s.rules.horizon);
  return (
    <section className="panel budget-panel">
      <h2>
        Dasar dana yang tersedia{" "}
        <span className="subtle">
          · saat ini, horizon {s.rules.horizon} hari
        </span>
      </h2>
      <div className="budget-steps">
        <div>
          <small>Kas aktual</small>
          <strong>{rupiah(p.cash)}</strong>
        </div>
        <span>−</span>
        <div>
          <small>Dana terlindungi neto</small>
          <strong>{rupiah(p.protected)}</strong>
        </div>
        <span>−</span>
        <div>
          <small>Kebutuhan operasi</small>
          <strong>{rupiah(p.operating)}</strong>
        </div>
        <span>=</span>
        <div>
          <small>Kas untuk utang</small>
          <strong>{rupiah(p.budget)}</strong>
        </div>
      </div>
      {p.operatingShortfall > 0 && (
        <p className="text-danger">
          Kebutuhan operasi belum tertutup {rupiah(p.operatingShortfall)}.
        </p>
      )}
      <small className="subtle">
        Pos pendanaan kebutuhan dibebankan satu kali. Cadangan produksi minimum
        memperhitungkan rencana produksi yang sudah ada.
      </small>
      {s.recurringRules.length > 0 && (
        <p className="inline-note">
          Termasuk tanggungan kas {rupiah(routine.cash)}; potongan setoran{" "}
          {rupiah(routine.offset)} tidak dikurangkan sebagai kas keluar kedua.{" "}
          {routine.incomplete > 0
            ? `${routine.incomplete} jadwal belum ditentukan; anggaran belum lengkap.`
            : ""}{" "}
          <Link className="text-link" href="/finance/recurring">
            Tinjau tanggungan rutin →
          </Link>
        </p>
      )}
    </section>
  );
}
function Reports({
  state: s,
  filter: rawFilter,
  query,
  role,
}: {
  state: State;
  filter: ReportFilter;
  query: Record<string, string | undefined>;
  role: Role;
}) {
  const view = reportView(query.view, role),
    f = applicableFilter(view, rawFilter),
    r = report(s, f);
  const tabs = [
    role === "owner" ? ["daily", "Harian"] : ["profit", "Laba & rugi"],
    ["cash", "Arus kas"],
    ["sales", "Penjualan"],
    ["production", "Produksi"],
    ["returns", "Retur"],
    ["receivables", "Piutang"],
    ["recurring", "Tanggungan"],
    ["debts", "Utang"],
    ["savings", "Tabungan"],
  ].filter(([view]) => role === "owner" || !privateReport(view));
  const qs = new URLSearchParams(
    Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])),
  );
  qs.set("from", f.from);
  qs.set("to", f.to);
  qs.set("view", view);
  const link = (v: string) => {
    const next = new URLSearchParams(qs);
    next.set("view", v);
    next.delete("page");
    return `/reports?${next}`;
  };
  let headers: string[] = [],
    rows: TableRow[] = [];
  if (view === "profit" || view === "sales") {
    headers = [
      "Tanggal penjualan",
      "Lapak / pelanggan",
      "Produk",
      "Qty",
      "Harga setoran / unit",
      "Omzet",
      "Sumber",
    ];
    rows = salesReportRows(s, r.sales).map((x) => ({
      id: x.id,
      cells: [
        dateLabel(x.date),
        x.outlet,
        x.productName,
        `${x.qty} ${x.unit}`,
        money(x.price),
        money(x.amount),
        source(x.source),
      ],
      search: x.search,
    }));
  } else if (view === "cash") {
    headers = [
      "Tanggal kas",
      "Keterangan",
      "Akun",
      "Kategori",
      "Nilai bertanda",
      "Sumber",
    ];
    rows = r.ledger.map((x) => ({
      id: x.id,
      cells: [
        dateLabel(x.date),
        x.description,
        s.accounts.find((a) => a.id === x.accountId)?.name,
        categoryLabel(x.category),
        money(x.amount),
        source(x.source),
      ],
      search: x.description,
    }));
  } else if (view === "production") {
    headers = ["Tanggal", "Batch", "Biaya", "Status", "Sumber"];
    rows = s.batches
      .filter(
        (b) =>
          b.date >= f.from &&
          b.date <= f.to &&
          (!f.productId ||
            s.lots.some(
              (l) => l.batchId === b.id && l.productId === f.productId,
            )),
      )
      .map((b) => ({
        id: b.id,
        cells: [
          dateLabel(b.date),
          b.id.slice(0, 8),
          b.uncosted ? "—" : money(b.totalCost),
          b.uncosted ? "Jumlah saja" : b.estimated ? "Estimasi" : "Aktual",
          source(b.id),
        ],
      }));
  } else if (view === "returns") {
    headers = [
      "Rekonsiliasi",
      "Lapak",
      "Produk",
      "Retur layak",
      "Rusak",
      "Sumber",
    ];
    rows = s.reconciliations
      .filter((x) => x.date >= f.from && x.date <= f.to)
      .flatMap((x) => {
        const d = s.deliveries.find((d) => d.id === x.deliveryId);
        if (f.outletId && d?.outletId !== f.outletId) return [];
        return x.lines
          .filter((l) => {
            const dl = d?.lines.find((i) => i.id === l.lineId);
            return (
              !f.productId ||
              s.lots.find((lot) => lot.id === dl?.lotId)?.productId ===
                f.productId
            );
          })
          .map((l) => {
            const dl = d?.lines.find((i) => i.id === l.lineId),
              lot = s.lots.find((lot) => lot.id === dl?.lotId);
            return {
              id: x.id + l.lineId,
              search: `${s.outlets.find((o) => o.id === d?.outletId)?.name ?? ""} ${ref(s, lot?.productId ?? "")}`,
              cells: [
                dateLabel(x.date),
                s.outlets.find((o) => o.id === d?.outletId)?.name,
                ref(s, lot?.productId ?? ""),
                l.returned,
                l.damaged,
                source(x.id),
              ],
            };
          });
      });
  } else if (view === "receivables") {
    headers = [
      "Tanggal tagihan",
      "Lapak",
      "Nilai",
      "Sisa piutang saat ini",
      "Sumber",
    ];
    rows = s.sales
      .filter(
        (x) =>
          x.date >= f.from &&
          x.date <= f.to &&
          (!f.outletId || x.outletId === f.outletId) &&
          (!f.productId || x.productId === f.productId),
      )
      .map((x) => ({
        id: x.id,
        search: s.outlets.find((o) => o.id === x.outletId)?.name ?? "",
        cells: [
          dateLabel(x.date),
          s.outlets.find((o) => o.id === x.outletId)?.name,
          money(x.amount),
          money(saleDue(s, x.id)),
          source(x.source),
        ],
      }));
  } else if (view === "debts") {
    headers = [
      "Kreditur",
      "Sisa pokok saat ini",
      "Bunga / biaya saat ini",
      "Jatuh tempo",
      "Sumber",
    ];
    rows = s.debts.map((d) => ({
      id: d.id,
      search: d.creditor,
      cells: [
        d.creditor,
        money(d.principal),
        money(d.interest + d.fees),
        dateLabel(d.dueDate),
        source(d.id),
      ],
    }));
  } else if (view === "savings") {
    headers = ["Akun tabungan", "Saldo saat ini", "Perlindungan"];
    rows = s.accounts
      .filter((a) => a.kind === "savings")
      .map((a) => ({
        id: a.id,
        search: a.name,
        cells: [
          a.name,
          money(balance(s, a.id)),
          a.protected ? "Terlindungi" : "Fleksibel",
        ],
      }));
  }
  return (
    <>
      <div className="filter-tabs report-tabs">
        {tabs.map(([v, l]) => (
          <Link className={v === view ? "active" : ""} href={link(v)} key={v}>
            {l}
          </Link>
        ))}
      </div>
      <div className="report-toolbar">
        <DateFilter
          filter={f}
          path="/reports"
          extra={
            <>
              <input type="hidden" name="view" value={view} />
              {view === "daily" && (
                <select
                  name="section"
                  aria-label="Isi laporan harian"
                  key={query.section ?? "summary"}
                  defaultValue={
                    ["cash", "receipts"].includes(query.section ?? "")
                      ? query.section
                      : "summary"
                  }
                >
                  <option value="summary">Omzet & laba harian</option>
                  <option value="receipts">Setoran per pengiriman</option>
                  <option value="cash">Pengeluaran harian</option>
                </select>
              )}
              {view === "recurring" && (
                <select
                  name="section"
                  aria-label="Isi laporan tanggungan"
                  defaultValue={
                    query.section === "schedule" ? "schedule" : "payments"
                  }
                >
                  <option value="payments">Pembayaran tanggungan</option>
                  <option value="schedule">Jadwal tanggungan</option>
                </select>
              )}
              {["profit", "sales", "returns", "receivables"].includes(view) && (
                <select
                  name="outlet"
                  aria-label="Filter lapak"
                  defaultValue={f.outletId ?? ""}
                >
                  <option value="">Semua lapak</option>
                  {s.outlets.map((o) => (
                    <option value={o.id} key={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              )}
              {[
                "profit",
                "sales",
                "returns",
                "receivables",
                "production",
              ].includes(view) && (
                <select
                  name="product"
                  aria-label="Filter produk"
                  defaultValue={f.productId ?? ""}
                >
                  <option value="">Semua produk</option>
                  {s.products.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              {view === "cash" && (
                <select
                  name="account"
                  aria-label="Filter akun"
                  defaultValue={f.accountId ?? ""}
                >
                  <option value="">Semua akun</option>
                  {s.accounts.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
            </>
          }
        />
        <a className="button button-secondary" href={`/api/reports?${qs}`}>
          <Download size={16} />
          Ekspor CSV
        </a>
      </div>
      {view === "sales" && (
        <>
          <div className="summary-grid">
            <Summary label="Omzet penjualan" value={rupiah(r.revenue)} />
            <Summary
              label="Penjualan tercatat"
              value={`${r.sales.length} catatan`}
            />
            <Summary
              label="Sisa piutang penjualan"
              value={rupiah(sum(r.sales.map((x) => saleDue(s, x.id))))}
            />
          </div>
          <p className="inline-note">
            Omzet memakai jumlah terjual dan harga setoran yang tersimpan pada
            pengiriman atau penjualan. Harga jual lapak ke pelanggan tidak perlu
            dicatat. Piutang menunjukkan sisa saat ini.
          </p>
        </>
      )}
      {view === "profit" && (
        <>
          <div className="summary-grid">
            <Summary label="Omzet terverifikasi" value={rupiah(r.revenue)} />
            <Summary
              label={
                r.hasDailyPurchases
                  ? "Belanja bahan"
                  : r.hasUncosted
                    ? "Pemakaian bahan"
                    : "Biaya produksi terjual"
              }
              value={
                r.hasUncosted
                  ? r.scoped
                    ? "Tidak dibagi per produk"
                    : rupiah(
                        r.hasDailyPurchases
                          ? r.dailyPurchaseCost
                          : r.materialUseCost,
                      )
                  : rupiah(r.cost)
              }
            />
            <Summary
              label={
                r.hasUncosted
                  ? r.scoped
                    ? "Laba"
                    : "Arus kas bersih"
                  : r.scoped
                    ? "Setelah biaya & kerusakan"
                    : `Laba internal ${r.provisional ? "provisional" : "periode"}`
              }
              value={
                r.hasUncosted
                  ? r.scoped
                    ? "Tidak dihitung"
                    : rupiah(r.cashSurplus)
                  : rupiah(r.profit)
              }
            />
          </div>
          <div className="info-banner">
            <CircleAlert size={18} />
            <span>
              Omzet memakai tanggal penjualan; kas memakai tanggal penerimaan.
              Kerugian stok{" "}
              {r.losses.some((loss) => loss.uncosted)
                ? "belum dinilai"
                : rupiah(r.loss)}
              ; beban operasi {rupiah(r.expense)}; pendapatan lain{" "}
              {rupiah(r.otherIncome)}.{" "}
              {r.scoped
                ? "Beban umum usaha tidak dialokasikan secara arbitrer ke lapak / SKU."
                : ""}
              {r.hasUncosted
                ? " Produksi dicatat berdasarkan jumlah; biaya tidak dibagi per produk."
                : r.provisional
                  ? ` Masih ada ${r.pending.length} pengiriman terbuka, biaya estimasi, atau ${r.unclassifiedPayments.length} pembayaran tanggungan perlu klasifikasi. Laba belum final.`
                  : ""}
            </span>
          </div>
        </>
      )}
      {["debts", "savings"].includes(view) && (
        <p className="inline-note">
          Laporan posisi saldo saat ini; filter periode tidak mengubah saldo
          menjadi posisi historis.
        </p>
      )}
      {view === "daily" ? (
        <BusinessDayPage state={s} filter={f} query={query} />
      ) : view === "recurring" ? (
        <RecurringReport state={s} filter={f} query={query} />
      ) : (
        <DataTable
          title={tabs.find(([v]) => v === view)?.[1] ?? "Laporan"}
          path="/reports"
          query={query}
          columns={headers}
          rows={rows}
        />
      )}
    </>
  );
}
function RecordDetail({
  state: s,
  id,
  role,
}: {
  state: State;
  id: string;
  role: Role;
}) {
  const outlet = s.outlets.find((o) => o.id === id),
    purchase = s.purchases.find((item) => item.id === id),
    receipt = s.receipts.find((r) => r.id === id),
    delivery = s.deliveries.find((d) => d.id === id),
    batch = s.batches.find((b) => b.id === id),
    debt = s.debts.find((d) => d.id === id),
    run = s.runs.find((r) => r.id === id),
    op = s.operations.find((o) => o.id === id);
  const order = s.orders?.find((o) => o.id === id);
  if (order) return <OrderDetail state={s} order={order} />;
  const exists =
    collections.some((k) => s[k]?.some((r) => r.id === id)) ||
    s.ledger.some((e) => e.source === id) ||
    s.sales.some((x) => x.source === id) ||
    s.movements.some((move) => move.source === id);
  if (!exists) notFound();
  if (debt && role !== "owner") notFound();
  const title =
    outlet?.name ??
    debt?.creditor ??
    (purchase
      ? "Rincian belanja bahan"
      : delivery
        ? "Rincian pengiriman"
        : batch
          ? "Rincian produksi"
          : run
            ? "Hasil prioritas tersimpan"
            : `Rincian ${op?.cashCategoryChange ? "koreksi kategori pengeluaran" : op?.returnStockRecovery ? "pemulihan retur lama" : op?.receiptDeductionCorrection ? "koreksi potongan setoran" : op?.productionStockCorrection ? "koreksi jumlah hasil produksi" : op?.openingCorrection ? "koreksi stok awal bahan" : op ? actionLabel(op.type).toLowerCase() : "catatan"}`);
  const openingCorrection =
    role === "owner" && op?.type === "openingMaterial" && !op.openingCorrection
      ? openingMaterialCorrection(s, id)
      : undefined;
  const sales = s.sales.filter((x) =>
    outlet
      ? x.outletId === outlet.id
      : delivery
        ? s.reconciliations.some(
            (r) => r.deliveryId === delivery.id && r.id === x.source,
          )
        : x.source === id,
  );
  const cash = s.ledger.filter((x) =>
    outlet
      ? s.receipts.some(
          (r) =>
            r.outletId === outlet.id &&
            (r.source === x.source || r.id === x.receiptId),
        )
      : x.source === (receipt?.source ?? id) ||
        s.receipts.some(
          (r) => (r.source === id || r.id === id) && r.id === x.receiptId,
        ),
  );
  const linkedDeliveries = outlet
    ? s.deliveries.filter((d) => d.outletId === outlet.id)
    : delivery
      ? [delivery]
      : [];
  const btn = (
    kind: string,
    label: string,
    initial: Record<string, unknown> = {},
  ) => <CommandButton kind={kind} label={label} state={s} initial={initial} />;
  return (
    <>
      <Link
        href={
          outlet
            ? "/outlets"
            : debt
              ? "/finance/debts"
              : delivery
                ? "/distribution"
                : batch
                  ? "/production"
                  : purchase
                    ? "/materials"
                    : op?.returnStockRecovery ||
                        op?.productionStockCorrection ||
                        op?.type === "openingStock"
                      ? "/production"
                      : op?.type === "openingMaterial"
                        ? "/materials"
                        : "/finance/transactions"
        }
        className="back-link"
      >
        <ArrowLeft size={16} />
        Kembali ke daftar
      </Link>
      <PageHeader
        title={title}
        description={
          debt
            ? "Saldo dan riwayat pembayaran."
            : outlet
              ? "Pengiriman, setoran, dan piutang."
              : "Rincian dan riwayat transaksi."
        }
      >
        {delivery &&
          role === "owner" &&
          s.deliveryEditing &&
          deliveryEditability(s, id).eligible &&
          btn(
            "deliveryCorrection",
            "Ubah pengiriman",
            deliveryEditInput(s, id)!,
          )}
        {outlet
          ? btn("receipt", "Catat setoran", { outletId: outlet.id })
          : debt &&
              debt.status !== "settled" &&
              (debt.balanceKnown === false || debtBalance(debt) > 0)
            ? btn("debtPayment", "Catat pembayaran", { debtId: debt.id })
            : delivery && delivery.lines.some((l) => remainingQty(l) > 0)
              ? btn("reconcile", "Rekonsiliasi", {
                  deliveryId: delivery.id,
                  salesDate: delivery.date,
                })
              : openingCorrection?.eligible
                ? btn(
                    "correctOpeningMaterial",
                    "Koreksi stok awal",
                    openingCorrectionInput(s, id)!,
                  )
                : null}
      </PageHeader>
      {delivery && role === "owner" && !deliveryEditability(s, id).eligible && (
        <p className="inline-note">{deliveryEditability(s, id).reason}</p>
      )}
      {op?.cashCategoryChange && (
        <section className="panel detail-panel">
          <h2>Kategori pengeluaran dikoreksi</h2>
          <p>
            Transaksi tanggal {dateLabel(op.cashCategoryChange.date)}:{" "}
            {categoryLabel(op.cashCategoryChange.fromCategory)} →{" "}
            {categoryLabel(op.cashCategoryChange.toCategory)}.
          </p>
          <p>Saldo, nominal, dan tanggal uang keluar tetap sama.</p>
          <p>{s.audit.find((a) => a.source === op.id)?.reason}</p>
          <Link
            className="text-link"
            href={`/records/${op.cashCategoryChange.sourceId}`}
          >
            Lihat transaksi asal →
          </Link>
        </section>
      )}
      {op?.deliveryCorrection && (
        <section className="panel detail-panel">
          <h2>Koreksi pengiriman</h2>
          <p>
            Pengiriman {dateLabel(op.deliveryCorrection.before.date)} ·{" "}
            {ref(s, op.deliveryCorrection.before.outletId)}.
          </p>
          <Link
            className="text-link"
            href={`/distribution/${op.deliveryCorrection.deliveryId}`}
          >
            Lihat pengiriman terbaru
          </Link>
          {(["before", "after"] as const).map((version) => (
            <DataTable
              key={version}
              title={
                version === "before" ? "Sebelum koreksi" : "Setelah koreksi"
              }
              path={`/records/${id}`}
              searchable={false}
              columns={["Produk / lot", "Jumlah", "Harga per unit"]}
              rows={op.deliveryCorrection![version].lines.map((l) => ({
                id: l.id,
                cells: [
                  `${ref(s, s.lots.find((x) => x.id === l.lotId)?.productId ?? "")} · ${l.lotId.slice(0, 8)}`,
                  l.qty,
                  money(l.price),
                ],
              }))}
            />
          ))}
        </section>
      )}
      {op?.returnStockRecovery && (
        <section className="panel detail-panel">
          <h2>Rincian retur lama yang dipulihkan</h2>
          <p>
            {ref(
              s,
              s.lots.find((l) => l.id === op.returnStockRecovery!.lotId)
                ?.productId ?? "",
            )}
            . Jumlah barang, biaya, dan transaksi asal tetap.
          </p>
          {op.returnStockRecovery.returns.map((r) => (
            <p key={r.source}>
              {r.qty} unit untuk {dateLabel(r.date)} ·{" "}
              <Link className="text-link" href={`/records/${r.source}`}>
                Lihat laporan asal
              </Link>
            </p>
          ))}
        </section>
      )}
      {delivery &&
        s.operations.some((o) => o.deliveryCorrection?.deliveryId === id) && (
          <section className="panel detail-panel">
            <h2>Riwayat koreksi pengiriman</h2>
            {s.operations
              .filter((o) => o.deliveryCorrection?.deliveryId === id)
              .map((o) => (
                <p key={o.id}>
                  <Link className="text-link" href={`/records/${o.id}`}>
                    {dateLabel(o.date)} · Lihat sebelum dan sesudah koreksi
                  </Link>
                </p>
              ))}
          </section>
        )}
      {purchase && (
        <section className="panel detail-panel">
          <h2>Belanja {dateLabel(purchase.date)}</h2>
          <p>
            {purchase.dailyOnly
              ? "Catatan belanja per tanggal; tidak menghitung persediaan bahan."
              : "Catatan pembelian sebelumnya."}{" "}
            Total {rupiah(purchase.total)} ·{" "}
            {purchase.credit ? "Pembelian kredit" : "Pembayaran tunai"}.
          </p>
          <DataTable
            title="Bahan dibeli"
            path={`/records/${id}`}
            searchable={false}
            columns={["Bahan", "Jumlah", "Total biaya"]}
            rows={purchase.lines.map((line, index) => ({
              id: String(index),
              cells: [
                s.materials.find((material) => material.id === line.materialId)
                  ?.name,
                `${number(line.qty)} ${s.materials.find((material) => material.id === line.materialId)?.unit ?? ""}`,
                rupiah(line.amount),
              ],
            }))}
          />
        </section>
      )}
      {op?.type === "openingMaterial" && (
        <section className="panel detail-panel">
          <h2>
            {op.openingRecovery
              ? "Pemulihan riwayat stok awal"
              : op.openingCorrection
                ? "Koreksi stok awal bahan"
                : "Catatan stok awal bahan"}
          </h2>
          {openingCorrection?.material && (
            <p>
              <strong>
                Stok gudang saat ini: {number(openingCorrection.material.qty)}{" "}
                {openingCorrection.material.unit} ·{" "}
                {rupiah(openingCorrection.material.value)}
              </strong>
            </p>
          )}
          {s.movements
            .filter((m) => m.source === id)
            .map((m) => (
              <p key={m.id}>
                {s.materials.find((material) => material.id === m.itemId)?.name}{" "}
                · {number(m.qty)}{" "}
                {s.materials.find((material) => material.id === m.itemId)?.unit}{" "}
                · {rupiah(m.cost)} · {locationLabel(s, m.from)} →{" "}
                {locationLabel(s, m.to)}
              </p>
            ))}
          <p>{s.audit.find((entry) => entry.source === id)?.reason}</p>
          {op.openingCorrection && (
            <Link
              className="text-link"
              href={`/records/${op.openingCorrection.sourceId}`}
            >
              Lihat catatan stok awal asli →
            </Link>
          )}
          {openingCorrection && !openingCorrection.eligible && (
            <p className="inline-note">{openingCorrection.reason}</p>
          )}
          <p className="subtle">
            Riwayat asli tetap tersimpan. Koreksi dicatat terpisah dan tidak
            menambah atau mengurangi uang kas.
          </p>
        </section>
      )}
      {outlet && (
        <>
          <div className="summary-grid">
            <Summary
              label="Piutang saat ini"
              value={rupiah(outletDue(s, outlet.id))}
            />
            <Summary
              label="Setoran belum dialokasikan"
              value={rupiah(
                sum(
                  s.receipts
                    .filter((r) => r.outletId === outlet.id)
                    .map((r) => receiptFree(s, r.id)),
                ),
              )}
            />
            <Summary
              label="Kesepakatan setor"
              value={outlet.schedule || "Perlu konfirmasi"}
            />
          </div>
          <div className="section-actions">
            {btn("delivery", "Buat pengiriman", { outletId: outlet.id })}
            {btn("outlet", "Ubah lapak & harga", outlet)}
          </div>
        </>
      )}
      {debt && (
        <>
          <div className="summary-grid">
            <Summary
              label="Sisa pokok"
              value={
                debt.balanceKnown === false
                  ? "Belum diisi"
                  : rupiah(debt.principal)
              }
            />
            <Summary
              label="Bunga + biaya terutang"
              value={
                debt.balanceKnown === false
                  ? "Belum diisi"
                  : rupiah(debt.interest + debt.fees)
              }
            />
            <Summary
              label="Minimum kewajiban"
              value={rupiah(
                priority(s, today()).rows.find((r) => r.id === debt.id)
                  ?.minimum ?? 0,
              )}
            />
          </div>
          <div className="section-actions">
            {debt.balanceKnown === false &&
              debt.status !== "settled" &&
              btn("debtBalanceSet", "Isi saldo utang", { debtId: debt.id })}
            {s.recurringRules.some((r) => r.debtId === debt.id) && (
              <Link
                href="/finance/recurring"
                className="button button-secondary"
              >
                Lihat jadwal tanggungan
              </Link>
            )}
          </div>
          <details className="panel detail-panel disclosure">
            <summary>Rincian utang</summary>
            <p>Jatuh tempo: {dateLabel(debt.dueDate)}</p>
            <p>{debt.terms || "Ketentuan belum dikonfirmasi."}</p>
            <p>
              {debt.criticalReason ||
                "Tidak ada bukti risiko kritis yang dicatat."}
            </p>
            <p>
              Biaya bunga, risiko, dampak, dan komitmen yang belum diketahui
              tetap ditandai perlu konfirmasi.
            </p>
          </details>
          <DataTable
            title="Pembayaran kewajiban ini"
            columns={["Tanggal", "Nominal", "Pokok", "Bunga / biaya", "Sumber"]}
            path={`/finance/debts/${id}`}
            rows={s.debtPayments
              .filter((p) => p.debtId === id)
              .map((p) => ({
                id: p.id,
                cells: [
                  dateLabel(p.date),
                  money(p.amount),
                  p.allocation === "pending"
                    ? "Belum dirinci"
                    : money(p.principal),
                  p.allocation === "pending" ? "—" : money(p.interest + p.fees),
                  source(p.source ?? p.id),
                ],
              }))}
          />
        </>
      )}
      {op?.receiptDeductionCorrection && (
        <section className="panel detail-panel">
          <h2>Koreksi potongan setoran</h2>
          <p>
            Setoran tercatat{" "}
            {rupiah(op.receiptDeductionCorrection.previousAmount)} − potongan{" "}
            {rupiah(op.receiptDeductionCorrection.amount)} = kas diterima{" "}
            {rupiah(op.receiptDeductionCorrection.netAmount)}.
          </p>
          <Link
            className="text-link"
            href={`/records/${op.receiptDeductionCorrection.receiptId}`}
          >
            Lihat setoran asal →
          </Link>
        </section>
      )}
      {op?.materialCount && (
        <section className="panel detail-panel">
          <h2>Pemeriksaan sisa sebelum belanja</h2>
          <p className="subtle">
            Selisih dicatat sebagai pemakaian bahan, tanpa pembayaran tambahan
            atau pembagian biaya per produk.
          </p>
          <DataTable
            title="Sisa dan pemakaian bahan"
            path={`/records/${id}`}
            searchable={false}
            columns={[
              "Bahan",
              "Sebelum diperiksa",
              "Sisa sebelum belanja",
              "Terpakai",
            ]}
            rows={op.materialCount.items.map((item) => ({
              id: item.materialId,
              cells: [
                s.materials.find((material) => material.id === item.materialId)
                  ?.name,
                item.beforeQty,
                item.remainingQty,
                item.usedQty,
              ],
            }))}
          />
        </section>
      )}
      {op?.productionStockCorrection && (
        <section className="panel detail-panel">
          <h2>Koreksi jumlah hasil produksi</h2>
          <p>
            Jumlah hasil {number(op.productionStockCorrection.previousQty)} →{" "}
            {number(op.productionStockCorrection.qty)}; stok siap{" "}
            {number(op.productionStockCorrection.previousReady)} →{" "}
            {number(op.productionStockCorrection.ready)}.
          </p>
          <p>{s.audit.find((entry) => entry.source === id)?.reason}</p>
          <Link
            className="text-link"
            href={`/records/${op.productionStockCorrection.originSourceId}`}
          >
            Lihat catatan awal →
          </Link>
        </section>
      )}
      {batch && (
        <>
          {batch.targets && (
            <section className="panel detail-panel">
              <h2>Target saat pencatatan produksi</h2>
              <ProductionTargetPreview state={s} rows={batch.targets} />
              <p className="subtle">
                Target memperhitungkan stok siap saat produksi disimpan. Koreksi
                jumlah setelahnya tetap dicatat terpisah dalam riwayat.
              </p>
            </section>
          )}
          {batch.uncosted ? (
            <p className="inline-note">
              Hasil produksi dicatat berdasarkan jumlah. Sisa bahan diperiksa
              saat belanja berikutnya.
            </p>
          ) : (
            <div className="summary-grid">
              <Summary
                label="Total biaya batch"
                value={
                  batch.uncosted ? "Tidak dirinci" : rupiah(batch.totalCost)
                }
              />
              <Summary
                label="Biaya langsung"
                value={rupiah(batch.directCost)}
              />
              <Summary
                label="Status biaya"
                value={
                  batch.uncosted
                    ? "Jumlah produk saja"
                    : batch.estimated
                      ? "Estimasi"
                      : "Aktual"
                }
              />
            </div>
          )}
          {!batch.uncosted && (
            <DataTable
              title="Bahan terpakai"
              path={`/production/${id}`}
              columns={["Bahan", "Kuantitas", "Biaya historis"]}
              rows={batch.inputs.map((l, i) => ({
                id: String(i),
                cells: [
                  s.materials.find((m) => m.id === l.materialId)?.name,
                  `${l.qty} ${s.materials.find((m) => m.id === l.materialId)?.unit}`,
                  money(l.cost),
                ],
              }))}
            />
          )}
          <DataTable
            title={batch.uncosted ? "Hasil produk" : "Hasil dan biaya lot"}
            path={`/production/${id}`}
            columns={[
              "Produk / lot",
              "Output",
              "Siap",
              ...(!batch.uncosted ? ["Total biaya"] : []),
              "Layak sampai",
            ]}
            rows={s.lots
              .filter((l) => l.batchId === id)
              .map((l) => ({
                id: l.id,
                cells: [
                  `${ref(s, l.productId)} · ${l.id.slice(0, 8)}`,
                  l.qty,
                  lotStock(l, today()).available,
                  ...(!batch.uncosted
                    ? [l.uncosted ? "—" : money(l.totalCost)]
                    : []),
                  dateLabel(l.expiresOn),
                ],
              }))}
          />
        </>
      )}
      {linkedDeliveries.map((d) => (
        <DataTable
          key={d.id}
          title={`Pengiriman ${dateLabel(d.date)} · ${deliveryStatus(d)}`}
          columns={[
            "Produk / lot",
            "Kirim",
            "Terjual",
            "Retur layak",
            "Rusak",
            "Sisa",
            "Harga snapshot",
          ]}
          path={`/distribution/${d.id}`}
          rows={d.lines.map((l) => ({
            id: l.id,
            cells: [
              `${ref(s, s.lots.find((x) => x.id === l.lotId)?.productId ?? "")} · ${l.lotId.slice(0, 8)}`,
              l.qty,
              l.sold,
              l.returned,
              l.damaged,
              remainingQty(l),
              money(l.price),
            ],
          }))}
        />
      ))}
      {sales.length > 0 && (
        <DataTable
          title="Penjualan & piutang"
          columns={[
            "Tanggal penjualan",
            "Produk",
            "Jumlah",
            "Harga setoran / unit",
            "Omzet",
            "Sisa piutang",
            "Sumber",
          ]}
          path={`/records/${id}`}
          rows={sales.map((x) => ({
            id: x.id,
            cells: [
              dateLabel(x.date),
              ref(s, x.productId),
              x.qty,
              money(x.price),
              money(x.amount),
              money(saleDue(s, x.id)),
              source(x.source),
            ],
          }))}
        />
      )}
      {cash.length > 0 && (
        <DataTable
          title="Dampak ledger kas"
          columns={["Tanggal kas", "Akun", "Kategori", "Nominal"]}
          path={`/records/${id}`}
          rows={cash.map((x) => ({
            id: x.id,
            cells: [
              dateLabel(x.date),
              s.accounts.find((a) => a.id === x.accountId)?.name,
              categoryLabel(cashCategory(s, x)),
              money(x.amount),
            ],
          }))}
        />
      )}
      {s.recurringPayments.some((p) => p.source === id) && (
        <DataTable
          title="Realisasi tanggungan"
          path={`/records/${id}`}
          columns={["Tanggal", "Tanggungan", "Nominal", "Metode"]}
          rows={s.recurringPayments
            .filter((p) => p.source === id)
            .map((p) => ({
              id: p.id,
              cells: [
                dateLabel(p.date),
                s.recurringCharges.find((c) => c.id === p.chargeId)?.name ??
                  s.recurringRules.find((r) => r.id === p.ruleId)?.name ??
                  "Tanggungan pemilik",
                money(p.amount),
                p.method === "outlet_offset"
                  ? "Potongan setoran · tidak ada kas keluar"
                  : "Pembayaran kas terpisah",
              ],
            }))}
        />
      )}
      {run && (
        <>
          <div className="summary-grid">
            <Summary
              label={`Anggaran · aturan v${run.rules.version}`}
              value={rupiah(run.result.budget)}
            />
            <Summary label="Minimum" value={rupiah(run.result.minimum)} />
            <Summary label="Kekurangan" value={rupiah(run.result.shortfall)} />
          </div>
          <DataTable
            title="Snapshot rekomendasi"
            path={`/records/${id}`}
            columns={["Kreditur", "Alasan", "Skor", "Saran", "Kurang"]}
            rows={run.result.rows.map((r) => ({
              id: r.id,
              cells: [
                r.creditor,
                r.reasons.join(" · "),
                `${r.score}–${r.maxScore}`,
                money(r.suggested),
                money(r.shortfall),
              ],
            }))}
          />
        </>
      )}
      {!outlet &&
        !debt &&
        !batch &&
        !delivery &&
        !run &&
        op?.type !== "openingMaterial" &&
        sales.length === 0 &&
        cash.length === 0 && (
          <section className="panel detail-panel">
            <ClipboardList size={24} />
            <h2>Catatan sumber</h2>
            <p>
              {op ? actionLabel(op.type) : "Perubahan data master / alokasi"} ·{" "}
              {dateLabel(op?.date ?? today())}
            </p>
            <p>Referensi ini tidak menimbulkan omzet atau arus kas tambahan.</p>
          </section>
        )}
      {op && (
        <div className="inline-note">
          Diposting{" "}
          {new Intl.DateTimeFormat("id-ID", {
            dateStyle: "long",
            timeStyle: "short",
            timeZone: "Asia/Jakarta",
          }).format(new Date(op.timestamp))}
          {op.reversedBy ? " · Telah dibalik melalui koreksi berjejak." : ""}
        </div>
      )}
    </>
  );
}
