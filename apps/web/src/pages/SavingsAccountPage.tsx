import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { http } from "../api/http";
import type { SavingsAccountDetail } from "../api/types";
import { isManager, useRole } from "../auth/permissions";
import { MoneyForm } from "../components/MoneyForm";
import {
  Alert,
  Badge,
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
import { formatAmount, formatNo, formatPercent, useLocale } from "../lib/format";

export default function SavingsAccountPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const role = useRole();
  const { id = "" } = useParams();
  const account = useQuery({
    queryKey: ["savings-account", id],
    queryFn: () =>
      http
        .get<{ account: SavingsAccountDetail }>(`/api/savings/accounts/${id}`)
        .then((r) => r.account),
  });
  const refresh = [["savings-account", id], ["savings"], ["member"], ["members"], ["dashboard"]];

  return (
    <QueryBoundary query={account}>
      {(a) => (
        <div className="space-y-6">
          <PageHeader
            title={`${t("savings.account")} ${formatNo("S", a.accountNo, locale)}`}
            subtitle={`${formatNo("M", a.member.memberNo, locale)} · ${memberLabel(a.member, locale)}`}
            actions={
              <Link
                to={`/members/${a.member.id}`}
                className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
              >
                {t("savings.viewMember")}
              </Link>
            }
          />
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3">
            <Stat label={t("savings.balance")} value={<Money value={a.balance} />} />
            <Stat label={t("savings.rate")} value={formatPercent(a.interestRate, locale)} />
            <Stat label={t("savings.openedOn")} value={<DateText iso={a.openedOn} long />} />
          </div>

          {a.member.status === "INACTIVE" ? (
            <Alert tone="warn">{t("errors.MEMBER_INACTIVE")}</Alert>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">
              <MoneyForm
                title={t("savings.deposit")}
                submitLabel={t("savings.deposit")}
                path={`/api/savings/accounts/${a.id}/deposit`}
                refresh={refresh}
                withNote
              />
              {isManager(role) && (
                <MoneyForm
                  title={t("savings.withdraw")}
                  submitLabel={t("savings.withdraw")}
                  path={`/api/savings/accounts/${a.id}/withdraw`}
                  refresh={refresh}
                  withNote
                  variant="secondary"
                  suggestion={{
                    label: t("savings.withdrawAll", { amount: formatAmount(a.balance, locale) }),
                    amount: a.balance,
                  }}
                />
              )}
            </div>
          )}

          <Card title={t("savings.statement")}>
            {a.transactions.length === 0 ? (
              <Empty>{t("savings.noTransactions")}</Empty>
            ) : (
              <Table caption={t("savings.statement")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("common.date")}</th>
                    <th className={thClass}>{t("savings.type")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("common.amount")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("savings.balance")}</th>
                    <th className={thClass}>{t("common.note")}</th>
                    <th className={thClass}>{t("common.by")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...a.transactions].reverse().map((row) => (
                    <tr key={row.id}>
                      <td className={tdClass}>
                        <DateText iso={row.date} />
                      </td>
                      <td className={tdClass}>
                        <Badge
                          tone={
                            row.type === "WITHDRAWAL"
                              ? "red"
                              : row.type === "INTEREST"
                                ? "blue"
                                : "green"
                          }
                        >
                          {t(`savings.types.${row.type}`)}
                        </Badge>
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        {row.type === "WITHDRAWAL" ? "−" : "+"}
                        <Money value={row.amount} symbol={false} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={row.balanceAfter} />
                      </td>
                      <td className={`${tdClass} max-w-xs truncate`}>{row.note ?? ""}</td>
                      <td className={tdClass}>{row.createdBy}</td>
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
