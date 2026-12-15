import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http, query } from "../api/http";
import type { Page, SavingsListItem } from "../api/types";
import { isManager, useRole } from "../auth/permissions";
import {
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
import { formatNo, formatPercent, useLocale } from "../lib/format";

export default function SavingsPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const role = useRole();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(search);
  const accounts = useQuery({
    queryKey: ["savings", { search: deferred, page }],
    queryFn: () =>
      http.get<Page<SavingsListItem>>(`/api/savings/accounts${query({ search: deferred, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title={t("nav.savings")}
        subtitle={t("savings.subtitle")}
        actions={
          isManager(role) ? (
            <Link
              to="/savings/interest"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {t("savings.interest")}
            </Link>
          ) : undefined
        }
      />
      <Card>
        <Field id="savings-search" label={t("members.searchLabel")} className="mb-4 max-w-md">
          <input
            id="savings-search"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder={t("members.searchPlaceholder")}
            className={inputClass}
          />
        </Field>
        <QueryBoundary query={accounts}>
          {(data) =>
            data.items.length === 0 ? (
              <Empty>{t("savings.none")}</Empty>
            ) : (
              <>
                <Table caption={t("nav.savings")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("savings.accountNo")}</th>
                      <th className={thClass}>{t("savings.member")}</th>
                      <th className={thClass}>{t("savings.openedOn")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("savings.rate")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("savings.balance")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((account) => (
                      <tr key={account.id}>
                        <td className={tdClass}>
                          <Link className="font-medium underline" to={`/savings/${account.id}`}>
                            {formatNo("S", account.accountNo, locale)}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <Link to={`/members/${account.member.id}`}>
                            {formatNo("M", account.member.memberNo, locale)} ·{" "}
                            {memberLabel(account.member, locale)}
                          </Link>
                        </td>
                        <td className={tdClass}>
                          <DateText iso={account.openedOn} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          {formatPercent(account.interestRate, locale)}
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={account.balance} />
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
