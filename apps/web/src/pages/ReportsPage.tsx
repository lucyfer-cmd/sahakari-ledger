import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { http, query } from "../api/http";
import type { DailyCollection, LoanAging, MemberStatement, TrialBalance } from "../api/types";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import { MemberPicker } from "../components/MemberPicker";
import {
  Badge,
  Button,
  Card,
  DateText,
  Empty,
  Money,
  PageHeader,
  QueryBoundary,
  Stat,
  Table,
  memberLabel,
  numClass,
  tdClass,
  thClass,
} from "../components/ui";
import { formatInteger, formatNo, useLocale } from "../lib/format";
import { useState } from "react";

const TABS = ["trial", "daily", "aging", "statement"] as const;
type Tab = (typeof TABS)[number];

function TrialBalanceReport() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [asOf, setAsOf] = useState(todayIso());
  const report = useQuery({
    queryKey: ["report", "trial", asOf],
    queryFn: () =>
      http
        .get<{ report: TrialBalance }>(`/api/reports/trial-balance${query({ asOf })}`)
        .then((r) => r.report),
    enabled: Boolean(asOf),
  });
  return (
    <div className="space-y-4">
      <div className="max-w-xs print:hidden">
        <BsDateInput id="trial-asof" label={t("reports.asOf")} value={asOf} onChange={setAsOf} />
      </div>
      <QueryBoundary query={report}>
        {(r) => (
          <>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              <Stat label={t("reports.assets")} value={<Money value={r.summary.assets} />} />
              <Stat
                label={t("reports.liabilities")}
                value={<Money value={r.summary.liabilities} />}
              />
              <Stat label={t("reports.equity")} value={<Money value={r.summary.equity} />} />
              <Stat label={t("reports.income")} value={<Money value={r.summary.income} />} />
              <Stat
                label={t("reports.expenses")}
                value={<Money value={r.summary.expenses} />}
                hint={
                  <>
                    {t("reports.surplus")}: <Money value={r.summary.surplus} />
                  </>
                }
              />
            </div>
            <Card
              title={`${t("reports.trialBalance")} — ${t("reports.asOf")} `}
              actions={<DateText iso={r.asOf} long />}
            >
              <Table caption={t("reports.trialBalance")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("ledger.code")}</th>
                    <th className={thClass}>{t("ledger.accountName")}</th>
                    <th className={thClass}>{t("ledger.type")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("ledger.debit")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("ledger.credit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.accounts.map((a) => (
                    <tr key={a.code}>
                      <td className={tdClass}>{a.code}</td>
                      <td className={tdClass}>{locale === "ne" ? a.nameNe : a.name}</td>
                      <td className={tdClass}>{t(`ledger.types.${a.type}`)}</td>
                      <td className={`${tdClass} ${numClass}`}>
                        {Number(a.debitBalance) > 0 ? (
                          <Money value={a.debitBalance} symbol={false} />
                        ) : (
                          ""
                        )}
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        {Number(a.creditBalance) > 0 ? (
                          <Money value={a.creditBalance} symbol={false} />
                        ) : (
                          ""
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td className={tdClass} colSpan={3}>
                      {t("common.total")}
                    </td>
                    <td className={`${tdClass} ${numClass}`}>
                      <Money value={r.totalDebit} symbol={false} />
                    </td>
                    <td className={`${tdClass} ${numClass}`}>
                      <Money value={r.totalCredit} symbol={false} />
                    </td>
                  </tr>
                </tbody>
              </Table>
              <p className="mt-3">
                <Badge tone={r.balanced ? "green" : "red"}>
                  {r.balanced ? t("reports.balanced") : t("reports.notBalanced")}
                </Badge>
              </p>
            </Card>
          </>
        )}
      </QueryBoundary>
    </div>
  );
}

function DailyReport() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [date, setDate] = useState(todayIso());
  const report = useQuery({
    queryKey: ["report", "daily", date],
    queryFn: () =>
      http
        .get<{ report: DailyCollection }>(`/api/reports/daily-collection${query({ date })}`)
        .then((r) => r.report),
    enabled: Boolean(date),
  });
  return (
    <div className="space-y-4">
      <div className="max-w-xs print:hidden">
        <BsDateInput id="daily-date" label={t("common.date")} value={date} onChange={setDate} />
      </div>
      <QueryBoundary query={report}>
        {(r) => (
          <>
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
              <Stat label={t("reports.deposits")} value={<Money value={r.totals.deposits} />} />
              <Stat
                label={t("reports.withdrawals")}
                value={<Money value={r.totals.withdrawals} />}
              />
              <Stat
                label={t("reports.loanRepayments")}
                value={<Money value={r.totals.loanRepayments} />}
                hint={
                  <>
                    {t("loans.principalPart")}: <Money value={r.totals.loanPrincipal} /> ·{" "}
                    {t("loans.interestPart")}: <Money value={r.totals.loanInterest} />
                  </>
                }
              />
              <Stat label={t("reports.netCash")} value={<Money value={r.totals.netCash} />} />
            </div>
            <Card title={t("reports.savingsTransactions")}>
              {r.savings.length === 0 ? (
                <Empty>{t("reports.nothingToday")}</Empty>
              ) : (
                <Table caption={t("reports.savingsTransactions")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("savings.accountNo")}</th>
                      <th className={thClass}>{t("savings.member")}</th>
                      <th className={thClass}>{t("savings.type")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                      <th className={thClass}>{t("common.by")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.savings.map((row) => (
                      <tr key={row.id}>
                        <td className={tdClass}>{formatNo("S", row.accountNo, locale)}</td>
                        <td className={tdClass}>{memberLabel(row.member, locale)}</td>
                        <td className={tdClass}>{t(`savings.types.${row.type}`)}</td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={row.amount} />
                        </td>
                        <td className={tdClass}>{row.receivedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
            <Card title={t("reports.loanPayments")}>
              {r.repayments.length === 0 ? (
                <Empty>{t("reports.nothingToday")}</Empty>
              ) : (
                <Table caption={t("reports.loanPayments")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("loans.loanNo")}</th>
                      <th className={thClass}>{t("savings.member")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.principalPart")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.interestPart")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                      <th className={thClass}>{t("common.by")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.repayments.map((row) => (
                      <tr key={row.id}>
                        <td className={tdClass}>{formatNo("L", row.loanNo, locale)}</td>
                        <td className={tdClass}>{memberLabel(row.member, locale)}</td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={row.principalPaid} symbol={false} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={row.interestPaid} symbol={false} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={row.amount} />
                        </td>
                        <td className={tdClass}>{row.receivedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </>
        )}
      </QueryBoundary>
    </div>
  );
}

function AgingReport() {
  const { t } = useTranslation();
  const locale = useLocale();
  const report = useQuery({
    queryKey: ["report", "aging"],
    queryFn: () => http.get<{ report: LoanAging }>("/api/reports/loan-aging").then((r) => r.report),
  });
  return (
    <QueryBoundary query={report}>
      {(r) => (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-5">
            <Stat
              label={t("reports.totalOverdue")}
              value={<Money value={r.totalOverdue} />}
              tone={Number(r.totalOverdue) > 0 ? "warn" : "default"}
            />
            {r.buckets.map((b) => (
              <Stat
                key={b.bucket}
                label={t("reports.daysBucket", {
                  bucket:
                    b.bucket === "90+"
                      ? `${formatInteger(90, locale)}+`
                      : b.bucket
                          .split("-")
                          .map((n) => formatInteger(n, locale))
                          .join("–"),
                })}
                value={<Money value={b.amount} />}
                hint={t("reports.loansCount", {
                  count: b.loans,
                  n: formatInteger(b.loans, locale),
                })}
              />
            ))}
          </div>
          <Card
            title={t("reports.loanAging")}
            actions={
              <span className="text-sm text-slate-500">
                <DateText iso={r.asOf} long />
              </span>
            }
          >
            {r.items.length === 0 ? (
              <Empty>{t("reports.noOverdue")}</Empty>
            ) : (
              <Table caption={t("reports.loanAging")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("loans.loanNo")}</th>
                    <th className={thClass}>{t("savings.member")}</th>
                    <th className={thClass}>{t("members.phone")}</th>
                    <th className={thClass}>{t("reports.oldestDue")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("reports.daysLate")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("loans.overdue")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("loans.outstanding")}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.items.map((row) => (
                    <tr key={row.loanId}>
                      <td className={tdClass}>
                        <Link className="font-medium underline" to={`/loans/${row.loanId}`}>
                          {formatNo("L", row.loanNo, locale)}
                        </Link>
                      </td>
                      <td className={tdClass}>{memberLabel(row.member, locale)}</td>
                      <td className={tdClass}>{row.member.phone}</td>
                      <td className={tdClass}>
                        <DateText iso={row.oldestDueDate} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Badge
                          tone={
                            row.daysOverdue > 90 ? "red" : row.daysOverdue > 30 ? "amber" : "slate"
                          }
                        >
                          {formatInteger(row.daysOverdue, locale)}
                        </Badge>
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={row.overdueAmount} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={row.principalOutstanding} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </QueryBoundary>
  );
}

function StatementReport({ initialMember }: { initialMember: string }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [memberId, setMemberId] = useState(initialMember);
  const report = useQuery({
    queryKey: ["report", "statement", memberId],
    queryFn: () =>
      http
        .get<{ report: MemberStatement }>(`/api/reports/member-statement/${memberId}`)
        .then((r) => r.report),
    enabled: Boolean(memberId),
  });
  return (
    <div className="space-y-4">
      <div className="max-w-md print:hidden">
        <MemberPicker
          id="statement-member"
          label={t("savings.member")}
          value={memberId}
          onChange={setMemberId}
        />
      </div>
      {!memberId && <Empty>{t("reports.chooseMember")}</Empty>}
      {memberId && (
        <QueryBoundary query={report}>
          {(r) => (
            <div className="space-y-4">
              <Card
                title={`${formatNo("M", r.member.memberNo, locale)} · ${memberLabel(r.member, locale)}`}
                actions={
                  <span className="text-sm text-slate-500">
                    <DateText iso={r.generatedOn} long />
                  </span>
                }
              >
                <p className="text-sm text-slate-600">
                  {r.member.address} · {r.member.phone} · {r.member.citizenshipNo}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {t("members.joined")}: <DateText iso={r.member.joinedOn} long />
                </p>
              </Card>
              {r.savingsAccounts.map((account) => (
                <Card
                  key={account.accountNo}
                  title={`${t("savings.account")} ${formatNo("S", account.accountNo, locale)}`}
                  actions={
                    <strong>
                      <Money value={account.balance} />
                    </strong>
                  }
                >
                  {account.transactions.length === 0 ? (
                    <Empty>{t("savings.noTransactions")}</Empty>
                  ) : (
                    <Table caption={t("savings.statement")}>
                      <thead>
                        <tr>
                          <th className={thClass}>{t("common.date")}</th>
                          <th className={thClass}>{t("savings.type")}</th>
                          <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                          <th className={`${thClass} ${numClass}`}>{t("savings.balance")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {account.transactions.map((row, i) => (
                          <tr key={i}>
                            <td className={tdClass}>
                              <DateText iso={row.date} />
                            </td>
                            <td className={tdClass}>
                              {t(`savings.types.${row.type as "DEPOSIT"}`)}
                            </td>
                            <td className={`${tdClass} ${numClass}`}>
                              <Money value={row.amount} symbol={false} />
                            </td>
                            <td className={`${tdClass} ${numClass}`}>
                              <Money value={row.balanceAfter} symbol={false} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>
              ))}
              {r.loans.map((loan) => (
                <Card
                  key={loan.loanNo}
                  title={`${t("loans.loan")} ${formatNo("L", loan.loanNo, locale)}`}
                  actions={
                    <Badge tone={loan.status === "ACTIVE" ? "blue" : "slate"}>
                      {t(`status.${loan.status as "ACTIVE"}`)}
                    </Badge>
                  }
                >
                  <p className="mb-2 text-sm text-slate-600">
                    {t("loans.principal")}: <Money value={loan.principal} /> ·{" "}
                    {t("loans.outstanding")}: <Money value={loan.principalOutstanding} /> ·{" "}
                    {t("loans.overdue")}: <Money value={loan.overdueAmount} />
                  </p>
                  {loan.payments.length > 0 && (
                    <Table caption={t("loans.payments")}>
                      <thead>
                        <tr>
                          <th className={thClass}>{t("common.date")}</th>
                          <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                          <th className={`${thClass} ${numClass}`}>{t("loans.principalPart")}</th>
                          <th className={`${thClass} ${numClass}`}>{t("loans.interestPart")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {loan.payments.map((p, i) => (
                          <tr key={i}>
                            <td className={tdClass}>
                              <DateText iso={p.date} />
                            </td>
                            <td className={`${tdClass} ${numClass}`}>
                              <Money value={p.amount} symbol={false} />
                            </td>
                            <td className={`${tdClass} ${numClass}`}>
                              <Money value={p.principalPaid} symbol={false} />
                            </td>
                            <td className={`${tdClass} ${numClass}`}>
                              <Money value={p.interestPaid} symbol={false} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Card>
              ))}
            </div>
          )}
        </QueryBoundary>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = TABS.includes(requested as Tab) ? (requested as Tab) : "trial";

  return (
    <div>
      <PageHeader
        title={t("nav.reports")}
        actions={
          <Button variant="secondary" onClick={() => window.print()}>
            {t("common.print")}
          </Button>
        }
      />
      <div role="tablist" className="mb-4 flex flex-wrap gap-2 print:hidden">
        {TABS.map((name) => (
          <Button
            key={name}
            role="tab"
            aria-selected={tab === name}
            variant={tab === name ? "primary" : "secondary"}
            onClick={() => setParams({ tab: name })}
          >
            {t(`reports.tabs.${name}`)}
          </Button>
        ))}
      </div>
      {tab === "trial" && <TrialBalanceReport />}
      {tab === "daily" && <DailyReport />}
      {tab === "aging" && <AgingReport />}
      {tab === "statement" && <StatementReport initialMember={params.get("member") ?? ""} />}
    </div>
  );
}
