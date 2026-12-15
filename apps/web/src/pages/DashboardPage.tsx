import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http } from "../api/http";
import type { DashboardSummary } from "../api/types";
import { isManager, useRole } from "../auth/permissions";
import {
  Badge,
  Card,
  DateText,
  Money,
  PageHeader,
  QueryBoundary,
  Stat,
  Table,
  numClass,
  tdClass,
  thClass,
} from "../components/ui";
import { formatInteger, useLocale } from "../lib/format";

export default function DashboardPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const role = useRole();
  const summary = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => http.get<{ summary: DashboardSummary }>("/api/dashboard").then((r) => r.summary),
  });

  return (
    <div>
      <PageHeader title={t("dashboard.title")} subtitle={t("dashboard.welcome")} />
      <QueryBoundary query={summary}>
        {(s) => (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3">
              <Stat
                label={t("dashboard.activeMembers")}
                value={formatInteger(s.activeMembers, locale)}
              />
              <Stat
                label={t("dashboard.totalSavings")}
                value={<Money value={s.totalSavings} />}
                hint={t("dashboard.accounts", {
                  count: s.savingsAccounts,
                  n: formatInteger(s.savingsAccounts, locale),
                })}
              />
              <Stat
                label={t("dashboard.loansOutstanding")}
                value={<Money value={s.loansOutstanding} />}
                hint={t("dashboard.activeLoans", {
                  count: s.activeLoans,
                  n: formatInteger(s.activeLoans, locale),
                })}
              />
              <Stat
                label={t("dashboard.overdue")}
                value={<Money value={s.overdueAmount} />}
                hint={t("dashboard.overdueLoans", {
                  count: s.overdueLoans,
                  n: formatInteger(s.overdueLoans, locale),
                })}
                tone={s.overdueLoans > 0 ? "warn" : "default"}
              />
              <Stat
                label={t("dashboard.todayDeposits")}
                value={<Money value={s.todayDeposits} />}
              />
              <Stat
                label={t("dashboard.todayRepayments")}
                value={<Money value={s.todayRepayments} />}
              />
            </div>

            <Card title={t("dashboard.quickActions")}>
              <div className="flex flex-wrap gap-2">
                <Link
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                  to="/members/new"
                >
                  {t("dashboard.newMember")}
                </Link>
                <Link
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                  to="/savings"
                >
                  {t("dashboard.takeDeposit")}
                </Link>
                {isManager(role) && (
                  <>
                    <Link
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                      to="/loans/new"
                    >
                      {t("dashboard.newLoan")}
                    </Link>
                    <Link
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                      to="/savings/interest"
                    >
                      {t("dashboard.postInterest")}
                    </Link>
                  </>
                )}
              </div>
            </Card>

            <Card title={t("dashboard.recent")}>
              <Table caption={t("dashboard.recent")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("ledger.entryNo")}</th>
                    <th className={thClass}>{t("common.date")}</th>
                    <th className={thClass}>{t("ledger.description")}</th>
                    <th className={thClass}>{t("ledger.source")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.recentEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className={tdClass}>{formatInteger(entry.entryNo, locale)}</td>
                      <td className={tdClass}>
                        <DateText iso={entry.date} />
                      </td>
                      <td className={tdClass}>{entry.description}</td>
                      <td className={tdClass}>
                        <Badge tone="slate">
                          {t(`ledger.sources.${entry.source as "MANUAL"}`)}
                        </Badge>
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={entry.amount} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
