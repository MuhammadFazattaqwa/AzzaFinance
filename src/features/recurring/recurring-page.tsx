import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Clock3 } from "lucide-react";
import { ActionMenu } from "@/components/ui/action-menu";
import type { State } from "@/lib/domain/types";
import { PageHeader } from "@/components/data/page-header";
import { CommandButton } from "@/components/forms/command-form";
import { StatusBadge } from "@/components/ui/status-badge";
import { DataTable } from "@/components/data/data-table";
import { today, dateLabel, rupiah } from "@/lib/formatting";
import { frequencyLabel } from "./policy";
import { recurringBudget, scheduleDescription } from "./schedule";
import { PaymentButton } from "./payment-dialog";
import { debtBalance } from "@/lib/domain/finance";
import { HolidayButton } from "@/features/holidays/holiday-editor";
import { HolidayList } from "@/features/holidays/holiday-list";
import { recurringPaymentState } from "./payment-state";
import { holidayOn } from "@/features/holidays/service";
import { isActualBelanja, canAddBelanja } from "./actual-belanja";

export function RecurringPage({
  state: s,
  date = today(),
}: {
  state: State;
  date?: string;
}) {
  const active = s.recurringRules.filter((r) => r.status === "active"),
    settled = s.recurringRules.filter((r) => r.status === "settled");
  const budget = recurringBudget(s, date, s.rules.horizon),
    agenda = budget.agenda.filter((a) => a.date === date);
  const frequencies = [
    "daily",
    "weekly",
    "fortnightly",
    "monthly",
    "interval",
  ] as const;
  return (
    <>
      <PageHeader
        title="Tanggungan rutin"
        description="Jadwal, pembayaran, dan utang dalam satu catatan."
      >
        {Array.isArray(s.holidays) && <HolidayButton state={s} />}
        <CommandButton
          kind="recurringRule"
          state={s}
          label="Tambah tanggungan"
        />
      </PageHeader>
      <div className="module-content recurring-workspace">
        {holidayOn(s, date) && (
          <div className="alert alert-info">
            Libur: {holidayOn(s, date)!.reason}. Hanya tanggungan yang dipilih
            yang ditiadakan; tanggungan lain tetap berjalan.
          </div>
        )}
        <HolidayList state={s} />
        {!s.recurringRules.length ? (
          <section className="panel recurring-empty">
            <h2>Mulai dari daftar tanggungan Anda</h2>
            <p>Simpan nominal, lalu terapkan jadwal pembayaran.</p>
            <CommandButton
              kind="recurringImport"
              state={s}
              label="Terapkan ketetapan pemilik"
            />
          </section>
        ) : (
          <>
            {!s.operations.some((o) => o.type === "recurringOwnerSchedule") && (
              <div className="recurring-setup">
                <span>Jadwal pembayaran Anda siap diterapkan.</span>
                <CommandButton
                  kind="recurringOwnerSchedule"
                  state={s}
                  label="Terapkan jadwal pemilik"
                  variant="secondary"
                />
              </div>
            )}
            {active.some((r) => !r.ongoing && !r.debtId) && (
              <div className="recurring-setup">
                <span>Hubungkan tanggungan dengan catatan utang.</span>
                <CommandButton
                  kind="recurringDebtSync"
                  state={s}
                  label="Hubungkan"
                  variant="secondary"
                />
              </div>
            )}
            <div className="recurring-toolbar">
              <form action="/finance/recurring">
                <label className="form-field">
                  <span>Tanggal tinjauan</span>
                  <input type="date" name="date" defaultValue={date} required />
                </label>
                <button className="button button-secondary" type="submit">
                  Tampilkan
                </button>
              </form>
              <Link className="text-link" href="/finance/debts">
                Lihat utang <ArrowUpRight size={15} />
              </Link>
            </div>
            <div className="summary-grid recurring-summary">
              <section className="summary-card">
                <small>Belum dibayar · {dateLabel(date)}</small>
                <strong>
                  {rupiah(
                    agenda
                      .filter((a) => a.rule.method === "cash")
                      .reduce((n, a) => n + a.remaining, 0),
                  )}
                </strong>
              </section>
              <section className="summary-card">
                <small>Potongan setoran</small>
                <strong>
                  {rupiah(
                    agenda
                      .filter((a) => a.rule.method === "outlet_offset")
                      .reduce((n, a) => n + a.remaining, 0),
                  )}
                </strong>
              </section>
              <section className="summary-card">
                <small>Cadangan {s.rules.horizon} hari + tunggakan</small>
                <strong>{rupiah(budget.cash)}</strong>
              </section>
            </div>
            {budget.incomplete > 0 && (
              <div className="alert alert-warning">
                {budget.incomplete} jadwal belum lengkap. Lengkapi melalui menu
                pengaturan tanggungan.
              </div>
            )}
            <div className="recurring-totals period-strip">
              {frequencies
                .filter((frequency) =>
                  active.some((r) => r.frequency === frequency),
                )
                .map((frequency) => (
                  <div key={frequency}>
                    <small>{frequencyLabel[frequency]}</small>
                    <strong>
                      {rupiah(
                        active
                          .filter((r) => r.frequency === frequency)
                          .reduce((n, r) => n + r.amount, 0),
                      )}
                    </strong>
                  </div>
                ))}
            </div>
            {frequencies.map((frequency) => {
              const rules = active.filter((r) => r.frequency === frequency);
              if (!rules.length) return null;
              return (
                <section className="panel commitment-group" key={frequency}>
                  <div className="panel-header">
                    <h2>{frequencyLabel[frequency]}</h2>
                    <span className="subtle">{rules.length} tanggungan</span>
                  </div>
                  <div className="commitment-list">
                    {rules.map((rule) => {
                      const paymentState = recurringPaymentState(s, rule, date);
                      const due = budget.agenda
                        .filter(
                          (a) =>
                            a.rule.id === rule.id &&
                            a.date <= date &&
                            a.remaining > 0,
                        )
                        .sort((a, b) => a.date.localeCompare(b.date))[0];
                      const debt = s.debts.find((d) => d.id === rule.debtId),
                        attendanceUnknown = due?.attendance === "unknown";
                      return (
                        <article
                          className="recurring-rule commitment-row"
                          key={rule.id}
                        >
                          <div className="commitment-name">
                            <h3>{rule.name}</h3>
                            <p>
                              {scheduleDescription(rule)}
                              {rule.effectiveFrom > date &&
                              !["fortnightly", "interval"].includes(
                                rule.frequency,
                              )
                                ? ` · mulai ${dateLabel(rule.effectiveFrom)}`
                                : ""}
                            </p>
                            {debt && (
                              <Link
                                className="commitment-debt"
                                href={`/finance/debts/${debt.id}`}
                              >
                                {debt.balanceKnown === false
                                  ? "Saldo utang belum diisi"
                                  : `Sisa utang ${rupiah(debtBalance(debt))}`}{" "}
                                <ArrowUpRight size={12} />
                              </Link>
                            )}
                            {isActualBelanja(rule) &&
                              paymentState.row &&
                              paymentState.row.paid > 0 && (
                                <p className="commitment-budget">
                                  <span>
                                    Anggaran {rupiah(paymentState.row.amount)}
                                  </span>
                                  {paymentState.row.paid >
                                    paymentState.row.amount && (
                                    <span className="commitment-budget-over">
                                      Lebih{" "}
                                      {rupiah(
                                        paymentState.row.paid -
                                          paymentState.row.amount,
                                      )}
                                    </span>
                                  )}
                                </p>
                              )}
                          </div>
                          <div className="commitment-overview">
                            <div className="commitment-amount">
                              <strong>
                                {rupiah(
                                  (!due &&
                                  paymentState.label === "Terbayar" &&
                                  isActualBelanja(rule)
                                    ? paymentState.row?.paid
                                    : undefined) ??
                                    due?.remaining ??
                                    paymentState.row?.amount ??
                                    rule.amount,
                                )}
                              </strong>
                              <small>
                                {due
                                  ? `Untuk ${dateLabel(due.date)}`
                                  : `Tinjauan ${dateLabel(date)}`}
                              </small>
                              {paymentState.row &&
                                paymentState.row.paid > 0 &&
                                paymentState.row.remaining > 0 && (
                                  <small>
                                    Sudah dibayar{" "}
                                    {rupiah(paymentState.row.paid)}
                                  </small>
                                )}
                            </div>
                            <div className="commitment-state">
                              {["Belum jatuh tempo", "Belum mulai"].includes(
                                paymentState.label,
                              ) ? (
                                <span className="commitment-upcoming">
                                  <Clock3 size={14} aria-hidden="true" />
                                  {paymentState.label}
                                </span>
                              ) : (
                                <StatusBadge tone={paymentState.tone}>
                                  {paymentState.label}
                                </StatusBadge>
                              )}
                              {due && due.date !== date && (
                                <small>{dateLabel(date)}</small>
                              )}
                            </div>
                          </div>
                          <div className="commitment-actions">
                            {attendanceUnknown ? (
                              <CommandButton
                                kind="attendance"
                                state={s}
                                initial={{ ruleId: rule.id, date: due.date }}
                                label="Kehadiran"
                                variant="secondary"
                              />
                            ) : due && due.date <= today() ? (
                              <PaymentButton
                                state={s}
                                ruleId={rule.id}
                                amount={due?.remaining}
                                chargeDate={due?.date}
                                disabled={!due || due.date > today()}
                                label={
                                  due.date < date ? "Bayar tunggakan" : "Bayar"
                                }
                              />
                            ) : null}
                            {!due &&
                              paymentState.label === "Terbayar" &&
                              canAddBelanja(s, rule, date) && (
                                <PaymentButton
                                  state={s}
                                  ruleId={rule.id}
                                  chargeDate={date}
                                  amount={0}
                                  label="Tambah belanja"
                                  variant="secondary"
                                />
                              )}
                            <ActionMenu label={`Pengaturan ${rule.name}`}>
                              <CommandButton
                                kind="recurringRule"
                                state={s}
                                initial={rule}
                                label="Ubah"
                                variant="ghost"
                              />
                              {rule.attendanceRequired && (
                                <CommandButton
                                  kind="attendance"
                                  state={s}
                                  initial={{ ruleId: rule.id, date }}
                                  label="Kehadiran"
                                  variant="ghost"
                                />
                              )}
                              {debt?.balanceKnown === false && (
                                <CommandButton
                                  kind="debtBalanceSet"
                                  state={s}
                                  initial={{ debtId: debt.id }}
                                  label="Isi saldo utang"
                                  variant="ghost"
                                />
                              )}
                              {!rule.ongoing && (
                                <CommandButton
                                  kind="recurringSettle"
                                  state={s}
                                  initial={{ ruleId: rule.id }}
                                  label="Tandai lunas"
                                  variant="ghost"
                                />
                              )}
                            </ActionMenu>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
            <details className="panel commitment-history">
              <summary>
                Riwayat pembayaran <span>{s.recurringPayments.length}</span>
              </summary>
              <DataTable
                title="Pembayaran"
                path="/finance/recurring"
                searchable={false}
                columns={[
                  "Tanggal",
                  "Tanggungan",
                  "Nominal",
                  "Sumber dana",
                  "Rincian",
                ]}
                rows={[...s.recurringPayments].reverse().map((p) => ({
                  id: p.id,
                  cells: [
                    dateLabel(p.date),
                    s.recurringRules.find((r) => r.id === p.ruleId)?.name,
                    rupiah(p.amount),
                    p.method === "outlet_offset"
                      ? "Potongan setoran"
                      : s.accounts.find((a) => a.id === p.accountId)?.name,
                    <Link
                      key="r"
                      href={`/records/${p.source}`}
                      className="text-link"
                    >
                      Lihat
                    </Link>,
                  ],
                }))}
              />
            </details>
            {settled.length > 0 && (
              <details className="panel commitment-history">
                <summary>
                  Tanggungan lunas <span>{settled.length}</span>
                </summary>
                <div className="settled-list">
                  {settled.map((r) => (
                    <div key={r.id}>
                      <CheckCircle2 size={17} />
                      <strong>{r.name}</strong>
                      <StatusBadge tone="success">
                        Lunas · {dateLabel(r.settledOn)}
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </>
  );
}
