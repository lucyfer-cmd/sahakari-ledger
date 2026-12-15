import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http, query } from "../api/http";
import type { MemberListItem, Page } from "../api/types";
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
import { formatNo, useLocale } from "../lib/format";

export default function MembersPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const deferred = useDeferredValue(search);

  const members = useQuery({
    queryKey: ["members", { search: deferred, status, page }],
    queryFn: () =>
      http.get<Page<MemberListItem>>(`/api/members${query({ search: deferred, status, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title={t("nav.members")}
        actions={
          <Link
            to="/members/new"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            {t("members.new")}
          </Link>
        }
      />
      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px]">
          <Field id="member-search" label={t("members.searchLabel")}>
            <input
              id="member-search"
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
          <Field id="member-status" label={t("common.status")}>
            <select
              id="member-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">{t("common.all")}</option>
              <option value="ACTIVE">{t("status.ACTIVE")}</option>
              <option value="INACTIVE">{t("status.INACTIVE")}</option>
            </select>
          </Field>
        </div>

        <QueryBoundary query={members}>
          {(data) =>
            data.items.length === 0 ? (
              <Empty>{t("members.none")}</Empty>
            ) : (
              <>
                <Table caption={t("nav.members")}>
                  <thead>
                    <tr>
                      <th className={thClass}>{t("members.no")}</th>
                      <th className={thClass}>{t("members.name")}</th>
                      <th className={thClass}>{t("members.phone")}</th>
                      <th className={thClass}>{t("members.address")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("members.savings")}</th>
                      <th className={`${thClass} ${numClass}`}>{t("members.loan")}</th>
                      <th className={thClass}>{t("members.joined")}</th>
                      <th className={thClass}>{t("common.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((member) => (
                      <tr key={member.id}>
                        <td className={tdClass}>{formatNo("M", member.memberNo, locale)}</td>
                        <td className={tdClass}>
                          <Link
                            className="font-medium text-slate-900 underline"
                            to={`/members/${member.id}`}
                          >
                            {memberLabel(member, locale)}
                          </Link>
                        </td>
                        <td className={tdClass}>{member.phone}</td>
                        <td className={tdClass}>{member.address}</td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={member.savingsBalance} />
                        </td>
                        <td className={`${tdClass} ${numClass}`}>
                          <Money value={member.loanOutstanding} />
                        </td>
                        <td className={tdClass}>
                          <DateText iso={member.joinedOn} />
                        </td>
                        <td className={tdClass}>
                          <Badge tone={member.status === "ACTIVE" ? "green" : "slate"}>
                            {t(`status.${member.status}`)}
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
