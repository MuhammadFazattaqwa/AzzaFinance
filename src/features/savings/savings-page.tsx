import Link from "next/link";
import { notFound } from "next/navigation";
import type { Account, Pocket, State } from "@/lib/domain/types";
import {
  balance,
  cashTotal,
  savingsTotal,
  reserved,
} from "@/lib/domain/finance";
import { dateLabel, rupiah } from "@/lib/formatting";
import { PageHeader } from "@/components/data/page-header";
import { DataTable } from "@/components/data/data-table";
import { CommandButton } from "@/components/forms/command-form";
import { StatusBadge } from "@/components/ui/status-badge";
import { accountKinds, settlementAccount } from "./service";

const accountPath = (id: string) => `/finance/savings/accounts/${id}`;
const pocketPath = (id: string) => `/finance/savings/pockets/${id}`;
function AccountActions({
  state: s,
  account: a,
}: {
  state: State;
  account: Account;
}) {
  return (
    <div className="row-actions savings-account-actions">
      <Link className="text-link" href={accountPath(a.id)}>
        Rincian
      </Link>
      <CommandButton
        state={s}
        kind="accountEdit"
        label="Ubah"
        variant="ghost"
        initial={{ ...a, opening: 0 }}
      />
      <CommandButton
        state={s}
        kind={a.archived ? "accountRestore" : "accountArchive"}
        label={a.archived ? "Pulihkan" : "Hapus"}
        variant="ghost"
        initial={{ accountId: a.id, protected: a.protected }}
      />
    </div>
  );
}
function PocketActions({
  state: s,
  pocket: p,
}: {
  state: State;
  pocket: Pocket;
}) {
  return (
    <div className="row-actions">
      <Link className="text-link" href={pocketPath(p.id)}>
        Rincian
      </Link>
      {!p.archived && (
        <CommandButton
          state={s}
          kind="pocket"
          label="Ubah"
          variant="ghost"
          initial={p}
        />
      )}
      <CommandButton
        state={s}
        kind={p.archived ? "pocketRestore" : "pocketArchive"}
        label={p.archived ? "Pulihkan" : "Hapus"}
        variant="ghost"
        initial={{ ...p, amount: 0, expectedAmount: p.amount }}
      />
    </div>
  );
}
export function SavingsPage({
  state: s,
  query = {},
}: {
  state: State;
  query?: Record<string, string | undefined>;
}) {
  const active = s.accounts.filter((a) => !a.archived),
    pockets = s.pockets.filter((p) => !p.archived),
    removed = s.accounts.filter((a) => a.archived),
    removedPockets = s.pockets.filter((p) => p.archived);
  return (
    <>
      <PageHeader
        title="Tabungan"
        description="Kelola akun, jenis tabungan, dan uang yang disisihkan."
      >
        {active.length > 1 && (
          <CommandButton
            state={s}
            kind="transfer"
            label="Transfer uang"
            variant="secondary"
          />
        )}
        <CommandButton
          state={s}
          kind="account"
          label="Tambah tabungan"
          initial={{ kind: "savings", opening: 0, protected: false }}
        />
      </PageHeader>
      <div className="module-content">
        <div className="summary-grid savings-overview">
          <section className="summary-card">
            <small>Total tabungan</small>
            <strong>{rupiah(savingsTotal(s))}</strong>
            <p className="subtle">
              Akun tabungan dan pos yang disisihkan, tanpa menghitung dana yang
              sama dua kali.
            </p>
          </section>
          <section className="summary-card">
            <small>Total uang usaha</small>
            <strong>{rupiah(cashTotal(s))}</strong>
            <p className="subtle">Termasuk kas, rekening bank, dan tabungan.</p>
          </section>
        </div>
        <p className="inline-note">
          Gunakan Ubah untuk mengganti nama atau jenis akun. Saldo dan riwayat
          tetap tersimpan.
        </p>
        <DataTable
          title="Daftar akun"
          path="/finance/savings"
          query={query}
          empty="Belum ada akun aktif. Tambahkan tabungan untuk mulai menyimpan uang."
          columns={[
            "Nama akun",
            "Jenis",
            { label: "Saldo", align: "right" },
            "Dana disisihkan",
            "Tindakan",
          ]}
          rows={active.map((a) => ({
            id: a.id,
            search: `${a.name} ${accountKinds[a.kind]}`,
            mobile: (
              <div className="savings-mobile">
                <div className="savings-mobile-heading">
                  <div>
                    <strong>{a.name}</strong>
                    <small>
                      {accountKinds[a.kind]}
                      {a.protected ? " · Terlindungi" : ""}
                    </small>
                  </div>
                  <strong>{rupiah(balance(s, a.id))}</strong>
                </div>
                <p>Disisihkan {rupiah(reserved(s, a.id))}</p>
                <AccountActions state={s} account={a} />
              </div>
            ),
            cells: [
              <span key="n">
                <strong>{a.name}</strong>
                {settlementAccount(s)?.id === a.id && (
                  <small className="cell-sub">Penerima setoran</small>
                )}
                {a.protected && (
                  <small className="cell-sub">Dana terlindungi</small>
                )}
              </span>,
              accountKinds[a.kind],
              rupiah(balance(s, a.id)),
              rupiah(reserved(s, a.id)),
              <AccountActions key="actions" state={s} account={a} />,
            ],
          }))}
        />
        <details className="savings-optional" open={pockets.length > 0}>
          <summary>
            Pos tabungan (opsional)
            {pockets.length > 0 ? ` · ${pockets.length} pos` : ""}
          </summary>
          <div className="savings-optional-body">
            <p className="inline-note">
              Contoh: Dana darurat atau Beli alat. Pos menyisihkan sebagian
              saldo akun, bukan menambah uang baru.
            </p>
            <div>
              <CommandButton
                state={s}
                kind="pocket"
                label="Tambah pos tabungan"
                variant="secondary"
              />
            </div>
            {pockets.length > 0 && (
              <DataTable
                title="Pos tabungan"
                path="/finance/savings"
                query={query}
                columns={[
                  "Pos / akun sumber",
                  "Disisihkan",
                  "Target",
                  "Tindakan",
                ]}
                rows={pockets.map((p) => ({
                  id: p.id,
                  search: `${p.name} ${s.accounts.find((a) => a.id === p.accountId)?.name ?? ""}`,
                  mobile: (
                    <div className="savings-mobile">
                      <div className="savings-mobile-heading">
                        <div>
                          <strong>{p.name}</strong>
                          <small>
                            {s.accounts.find((a) => a.id === p.accountId)?.name}
                          </small>
                        </div>
                        <strong>{rupiah(p.amount)}</strong>
                      </div>
                      <p>
                        Target{" "}
                        {p.target ? rupiah(p.target) : "belum ditetapkan"}
                      </p>
                      <PocketActions state={s} pocket={p} />
                    </div>
                  ),
                  cells: [
                    <span key="p">
                      <strong>{p.name}</strong>
                      <small className="cell-sub">
                        {s.accounts.find((a) => a.id === p.accountId)?.name}
                        {p.protected ? " · Terlindungi" : ""}
                      </small>
                    </span>,
                    rupiah(p.amount),
                    p.target ? rupiah(p.target) : "Belum ditetapkan",
                    <PocketActions key="actions" state={s} pocket={p} />,
                  ],
                }))}
              />
            )}
          </div>
        </details>
        {(removed.length > 0 || removedPockets.length > 0) && (
          <details
            className="savings-optional"
            open={Boolean(query.q || query.page)}
          >
            <summary>
              Akun dan pos yang dihapus ·{" "}
              {removed.length + removedPockets.length}
            </summary>
            <div className="savings-optional-body">
              <p className="inline-note">
                Riwayat tetap tersimpan. Pulihkan untuk menggunakan kembali akun
                atau pos.
              </p>
              {removed.length > 0 && (
                <DataTable
                  title="Akun dihapus dari daftar"
                  path="/finance/savings"
                  query={query}
                  columns={["Akun", "Jenis", "Saldo", "Tindakan"]}
                  rows={removed.map((a) => ({
                    id: a.id,
                    search: `${a.name} ${accountKinds[a.kind]}`,
                    cells: [
                      a.name,
                      accountKinds[a.kind],
                      rupiah(balance(s, a.id)),
                      <AccountActions key="actions" state={s} account={a} />,
                    ],
                  }))}
                />
              )}{" "}
              {removedPockets.length > 0 && (
                <DataTable
                  title="Pos dihapus dari daftar"
                  path="/finance/savings"
                  query={query}
                  columns={["Pos", "Akun sumber", "Tindakan"]}
                  rows={removedPockets.map((p) => ({
                    id: p.id,
                    search: `${p.name} ${s.accounts.find((a) => a.id === p.accountId)?.name ?? ""}`,
                    cells: [
                      p.name,
                      s.accounts.find((a) => a.id === p.accountId)?.name,
                      <PocketActions key="actions" state={s} pocket={p} />,
                    ],
                  }))}
                />
              )}
            </div>
          </details>
        )}
      </div>
    </>
  );
}
export function SavingsDetail({
  state: s,
  id,
  kind,
  query = {},
}: {
  state: State;
  id: string;
  kind: "accounts" | "pockets";
  query?: Record<string, string | undefined>;
}) {
  const account =
      kind === "accounts" ? s.accounts.find((a) => a.id === id) : undefined,
    pocket =
      kind === "pockets" ? s.pockets.find((p) => p.id === id) : undefined;
  if (!account && !pocket) notFound();
  return (
    <>
      <Link className="back-link" href="/finance/savings">
        ← Kembali ke tabungan
      </Link>
      <PageHeader
        title={account?.name ?? pocket!.name}
        description={
          account
            ? `${accountKinds[account.kind]} · rincian saldo dan transaksi.`
            : "Pos tabungan · bagian dari saldo akun sumber."
        }
      >
        {account ? (
          <>
            <CommandButton
              state={s}
              kind="accountEdit"
              label="Ubah akun"
              initial={{ ...account, opening: 0 }}
            />
            {!account.archived &&
              s.accounts.some((a) => !a.archived && a.id !== id) && (
                <CommandButton
                  state={s}
                  kind="transfer"
                  label="Transfer uang"
                  variant="secondary"
                  initial={{ fromId: id }}
                />
              )}
          </>
        ) : (
          !pocket!.archived && (
            <CommandButton
              state={s}
              kind="pocket"
              label="Ubah pos"
              initial={pocket!}
            />
          )
        )}
      </PageHeader>
      <div className="module-content">
        <section className="panel detail-panel">
          <h2>Rincian {account ? "akun" : "pos"}</h2>
          <StatusBadge
            tone={account?.archived || pocket?.archived ? "neutral" : "success"}
          >
            {account?.archived || pocket?.archived
              ? "Dihapus dari daftar"
              : "Aktif"}
          </StatusBadge>
          {account ? (
            <>
              <p>
                Jenis: <strong>{accountKinds[account.kind]}</strong>
              </p>
              <p>
                Saldo: <strong>{rupiah(balance(s, id))}</strong> · Disisihkan{" "}
                {rupiah(reserved(s, id))}
              </p>
              <p>
                {account.protected
                  ? "Dana terlindungi dari pengeluaran."
                  : "Dana dapat digunakan sesuai saldo yang tersedia."}
              </p>
            </>
          ) : (
            <>
              <p>
                Disisihkan: <strong>{rupiah(pocket!.amount)}</strong> · Target{" "}
                {rupiah(pocket!.target)}
              </p>
              <p>
                Akun sumber:{" "}
                <Link
                  className="text-link"
                  href={accountPath(pocket!.accountId)}
                >
                  {s.accounts.find((a) => a.id === pocket!.accountId)?.name}
                </Link>
              </p>
              <p>
                Mengubah atau melepas alokasi tidak memindahkan uang dan tidak
                menambah penghasilan.
              </p>
              <PocketActions state={s} pocket={pocket!} />
            </>
          )}
        </section>
        {account && (
          <DataTable
            title="Riwayat transaksi akun"
            path={accountPath(id)}
            query={query}
            columns={["Tanggal", "Keterangan", "Masuk", "Keluar", "Rincian"]}
            rows={[...s.ledger]
              .filter((e) => e.accountId === id)
              .reverse()
              .map((e) => ({
                id: e.id,
                search: e.description,
                cells: [
                  dateLabel(e.date),
                  e.description,
                  e.amount > 0 ? rupiah(e.amount) : "—",
                  e.amount < 0 ? rupiah(-e.amount) : "—",
                  <Link
                    className="text-link"
                    key="ref"
                    href={`/records/${e.source}`}
                  >
                    Lihat transaksi
                  </Link>,
                ],
              }))}
          />
        )}
        <DataTable
          title="Riwayat perubahan"
          path={account ? accountPath(id) : pocketPath(id)}
          searchable={false}
          columns={["Tanggal", "Perubahan", "Keterangan"]}
          rows={[...s.operations]
            .filter((o) =>
              account
                ? o.accountChange?.accountId === id
                : o.pocketChange?.pocketId === id,
            )
            .reverse()
            .map((o) => ({
              id: o.id,
              cells: [
                dateLabel(o.date),
                o.accountChange
                  ? `${o.accountChange.before.name} (${accountKinds[o.accountChange.before.kind]}) → ${o.accountChange.after.name} (${accountKinds[o.accountChange.after.kind]})${o.accountChange.after.archived ? " · Dihapus" : o.accountChange.before.archived ? " · Dipulihkan" : ""}`
                  : `${rupiah(o.pocketChange!.before.amount)} → ${rupiah(o.pocketChange!.after.amount)}${o.pocketChange!.after.archived ? " · Dihapus" : o.pocketChange!.before.archived ? " · Dipulihkan" : ""}`,
                s.audit.find((a) => a.source === o.id)?.reason ||
                  "Perubahan dicatat pemilik.",
              ],
            }))}
        />
      </div>
    </>
  );
}
