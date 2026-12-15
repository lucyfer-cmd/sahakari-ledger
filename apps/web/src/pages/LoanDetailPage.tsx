import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { http } from "../api/http";
import type { LoanDetail } from "../api/types";
import { MoneyForm } from "../components/MoneyForm";
import { ScheduleTable } from "../components/ScheduleTable";
import {
  Alert,
  Badge,
  Card,
  DateText,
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
import { formatAmount, formatInteger, formatNo, formatPercent, useLocale } from "../lib/format";

export default function LoanDetailPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { id = "" } = useParams();
  const loan = useQuery({
    queryKey: ["loan", id],
    queryFn: () => http.get<{ loan: LoanDetail }>(`/api/loans/${id}`).then((r) => r.loan),
  });
  const refresh = [["loan", id], ["loans"], ["member"], ["members"], ["dashboard"]];

  return (
    <QueryBoundary query={loan}>
      {(l) => {
        const suggestion = Number(l.overdueAmount) > 0 ? l.overdueAmount : l.nextDue?.amount;
        return (
          <div className="space-y-6">
            <PageHeader
              title={`${t("loans.loan")} ${formatNo("L", l.loanNo, locale)}`}
              subtitle={`${formatNo("M", l.member.memberNo, locale)} · ${memberLabel(l.member, locale)}${l.purpose ? ` · ${l.purpose}` : ""}`}
              actions={
                <>
                  <Badge tone={l.status === "ACTIVE" ? "blue" : "slate"}>
                    {t(`status.${l.status}`)}
                  </Badge>
                  <Link
                    to={`/members/${l.member.id}`}
                    className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                  >
                    {t("savings.viewMember")}
                  </Link>
                </>
              }
            />

            {l.status === "ACTIVE" && Number(l.overdueAmount) > 0 && (
              <Alert tone="warn">
                {t("loans.overdueNotice", {
                  count: l.overdueCount,
                  n: formatInteger(l.overdueCount, locale),
                  days: formatInteger(l.daysOverdue, locale),
                })}{" "}
                <strong>
                  <Money value={l.overdueAmount} />
                </strong>
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
              <Stat
                label={t("loans.principal")}
                value={<Money value={l.principal} />}
                hint={`${t(`loans.methods.${l.method}`)} · ${formatPercent(l.interestRate, locale)}`}
              />
              <Stat
                label={t("loans.totalPayable")}
                value={<Money value={l.totalPayable} />}
                hint={
                  <>
                    {t("loans.totalInterest")}: <Money value={l.totalInterest} />
                  </>
                }
              />
              <Stat
                label={t("loans.stillOwed")}
                value={<Money value={l.outstandingTotal} />}
                hint={
                  <>
                    {t("loans.principalLeft")}: <Money value={l.principalOutstanding} />
                  </>
                }
              />
              <Stat
                label={t("loans.nextDue")}
                value={l.nextDue ? <DateText iso={l.nextDue.dueDate} /> : "–"}
                hint={l.nextDue ? <Money value={l.nextDue.amount} /> : undefined}
              />
            </div>

            {l.status === "ACTIVE" && (
              <div className="max-w-md">
                <MoneyForm
                  title={t("loans.collect")}
                  submitLabel={t("loans.recordPayment")}
                  path={`/api/loans/${l.id}/payments`}
                  refresh={refresh}
                  suggestion={
                    suggestion
                      ? {
                          label: t("loans.useAmount", { amount: formatAmount(suggestion, locale) }),
                          amount: suggestion,
                        }
                      : undefined
                  }
                />
              </div>
            )}

            <Card title={t("loans.schedule")}>
              <ScheduleTable rows={l.installments} />
            </Card>

            <Card title={t("loans.payments")}>
              {l.payments.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">{t("loans.noPayments")}</p>
              ) : (
                <Table caption={t("loans.payments")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("common.date")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.principalPart")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.interestPart")}</th>
                      <th className={thClass}>{t("ledger.entryNo")}</th>
                      <th className={thClass}>{t("loans.receivedBy")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...l.payments].reverse().map((p) => (
                      <tr key={p.id}>
                        <td className={tdClass}>
                          <DateText iso={p.date} />
                        </td>
                        <td className={`${tdClass} ${numClass} font-medium`}>
                          <Money value={p.amount} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={p.principalPaid} symbol={false} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={p.interestPaid} symbol={false} />
                        </td>
                        <td className={tdClass}>{formatNo("J", p.journalEntryNo, locale)}</td>
                        <td className={tdClass}>{p.receivedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          </div>
        );
      }}
    </QueryBoundary>
  );
}
