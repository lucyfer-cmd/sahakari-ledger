import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http, query } from "../api/http";
import type { LoanListItem, Page } from "../api/types";
import { isManager, useRole } from "../auth/permissions";
import {
  Badge,
  Card,
  DateText,
  Empty,
  Field,
  Money,
  PageHeader,
  Pagination,
  QueryBoundary,
  Table,
  inputClass,
  memberLabel,
  numClass,
  tdClass,
  thClass,
} from "../components/ui";
import { formatInteger, formatNo, formatPercent, useLocale } from "../lib/format";

export default function LoansPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const role = useRole();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(search);
  const loans = useQuery({
    queryKey: ["loans", { search: deferred, status, page }],
    queryFn: () =>
      http.get<Page<LoanListItem>>(`/api/loans${query({ search: deferred, status, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title={t("nav.loans")}
        actions={
          isManager(role) ? (
            <Link
              to="/loans/new"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {t("loans.new")}
            </Link>
          ) : undefined
        }
      />
      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px]">
          <Field id="loan-search" label={t("members.searchLabel")}>
            <input
              id="loan-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t("members.searchPlaceholder")}
              className={inputClass}
            />
          </Field>
          <Field id="loan-status" label={t("common.status")}>
            <select
              id="loan-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">{t("common.all")}</option>
              <option value="ACTIVE">{t("status.ACTIVE")}</option>
              <option value="CLOSED">{t("status.CLOSED")}</option>
            </select>
          </Field>
        </div>
        <QueryBoundary query={loans}>
          {(data) =>
            data.items.length === 0 ? (
              <Empty>{t("loans.none")}</Empty>
            ) : (
              <>
                <Table caption={t("nav.loans")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("loans.loanNo")}</th>
                      <th className={thClass}>{t("savings.member")}</th>
                      <th className={thClass}>{t("loans.disbursedOn")}</th>
                      <th className={thClass}>{t("loans.terms")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.principal")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.outstanding")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("loans.overdue")}</th>
                      <th className={thClass}>{t("common.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((loan) => (
                      <tr key={loan.id}>
                        <td className={tdClass}>
                          <Link className="font-medium underline" to={`/loans/${loan.id}`}>
                            {formatNo("L", loan.loanNo, locale)}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <Link to={`/members/${loan.member.id}`}>
                            {memberLabel(loan.member, locale)}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <DateText iso={loan.disbursedOn} />
                        </td>
                        <td className={tdClass}>
                          {t(`loans.methods.${loan.method}`)} ·{" "}
                          {formatPercent(loan.interestRate, locale)} ·{" "}
                          {t("loans.months", {
                            count: loan.termMonths,
                            n: formatInteger(loan.termMonths, locale),
                          })}
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={loan.principal} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={loan.principalOutstanding} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          {Number(loan.overdueAmount) > 0 ? (
                            <span className="text-red-700">
                              <Money value={loan.overdueAmount} />{" "}
                              <span className="text-xs">
                                (
                                {t("loans.daysLate", {
                                  n: formatInteger(loan.daysOverdue, locale),
                                })}
                                )
                              </span>
                            </span>
                          ) : (
                            "–"
                          )}
                        </td>
                        <td className={tdClass}>
                          <Badge tone={loan.status === "ACTIVE" ? "blue" : "slate"}>
                            {t(`status.${loan.status}`)}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Pagination
                  page={data.page}
                  pageSize={data.pageSize}
                  total={data.total}
                  onChange={setPage}
                />
              </>
            )
          }
        </QueryBoundary>
      </Card>
    </div>
  );
}
