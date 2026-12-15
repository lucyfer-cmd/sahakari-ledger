import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { http } from "../api/http";
import type { MemberDetail } from "../api/types";
import { isManager, useRole } from "../auth/permissions";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import {
  Alert,
  Badge,
  Button,
  Card,
  DateText,
  Empty,
  Field,
  Money,
  PageHeader,
  QueryBoundary,
  Table,
  inputClass,
  memberLabel,
  numClass,
  tdClass,
  thClass,
  useErrorText,
} from "../components/ui";
import { formatNo, formatPercent, useLocale } from "../lib/format";

function OpenAccountForm({ memberId }: { memberId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorText = useErrorText();
  const [rate, setRate] = useState("6");
  const [openedOn, setOpenedOn] = useState(todayIso());
  const open = useMutation({
    mutationFn: () =>
      http.post<{ account: { id: string } }>("/api/savings/accounts", {
        memberId,
        interestRate: rate,
        openedOn,
      }),
    onSuccess: async ({ account }) => {
      await client.invalidateQueries({ queryKey: ["member", memberId] });
      void navigate(`/savings/${account.id}`);
    },
  });
  return (
    <form
      className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[160px_1fr_auto] sm:items-start"
      onSubmit={(event) => {
        event.preventDefault();
        open.mutate();
      }}
    >
      <Field id="open-rate" label={t("savings.ratePercent")}>
        <input
          id="open-rate"
          inputMode="decimal"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          className={inputClass}
        />
      </Field>
      <BsDateInput
        id="open-date"
        label={t("savings.openedOn")}
        value={openedOn}
        onChange={setOpenedOn}
      />
      <Button type="submit" className="sm:mt-6" disabled={open.isPending || !openedOn || !rate}>
        {t("savings.openAccount")}
      </Button>
      {open.isError && (
        <div className="sm:col-span-3">
          <Alert tone="error">{errorText(open.error)}</Alert>
        </div>
      )}
    </form>
  );
}

export default function MemberDetailPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const role = useRole();
  const { id = "" } = useParams();
  const client = useQueryClient();
  const errorText = useErrorText();
  const member = useQuery({
    queryKey: ["member", id],
    queryFn: () => http.get<{ member: MemberDetail }>(`/api/members/${id}`).then((r) => r.member),
  });
  const setStatus = useMutation({
    mutationFn: (status: "ACTIVE" | "INACTIVE") =>
      http.post(`/api/members/${id}/status`, { status }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["member", id] });
      await client.invalidateQueries({ queryKey: ["members"] });
    },
  });

  return (
    <QueryBoundary query={member}>
      {(m) => (
        <div className="space-y-6">
          <PageHeader
            title={memberLabel(m, locale)}
            subtitle={`${formatNo("M", m.memberNo, locale)} · ${m.fullName}`}
            actions={
              <>
                <Link
                  to={`/members/${m.id}/edit`}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                >
                  {t("common.edit")}
                </Link>
                {isManager(role) && (
                  <>
                    <Link
                      to={`/reports?tab=statement&member=${m.id}`}
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
                    >
                      {t("members.statement")}
                    </Link>
                    <Button
                      variant={m.status === "ACTIVE" ? "danger" : "secondary"}
                      disabled={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate(m.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")
                      }
                    >
                      {m.status === "ACTIVE" ? t("members.deactivate") : t("members.activate")}
                    </Button>
                  </>
                )}
              </>
            }
          />
          {setStatus.isError && <Alert tone="error">{errorText(setStatus.error)}</Alert>}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title={t("members.profile")}>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-slate-500">{t("common.status")}</dt>
                <dd>
                  <Badge tone={m.status === "ACTIVE" ? "green" : "slate"}>
                    {t(`status.${m.status}`)}
                  </Badge>
                </dd>
                <dt className="text-slate-500">{t("members.form.gender")}</dt>
                <dd>{t(`members.gender.${m.gender}`)}</dd>
                <dt className="text-slate-500">{t("members.form.dateOfBirth")}</dt>
                <dd>
                  <DateText iso={m.dateOfBirth} long />
                </dd>
                <dt className="text-slate-500">{t("members.phone")}</dt>
                <dd>{m.phone}</dd>
                <dt className="text-slate-500">{t("members.address")}</dt>
                <dd>{m.address}</dd>
                <dt className="text-slate-500">{t("members.form.citizenshipNo")}</dt>
                <dd>{m.citizenshipNo}</dd>
                <dt className="text-slate-500">{t("members.form.panNo")}</dt>
                <dd>{m.panNo ?? "-"}</dd>
                <dt className="text-slate-500">{t("members.joined")}</dt>
                <dd>
                  <DateText iso={m.joinedOn} long />
                </dd>
              </dl>
            </Card>

            <Card title={t("members.form.nominees")}>
              {m.nominees.length === 0 ? (
                <Empty>{t("members.form.noNominee")}</Empty>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {m.nominees.map((n) => (
                    <li key={n.id ?? n.fullName} className="py-2">
                      <p className="font-medium text-slate-900">{n.fullName}</p>
                      <p className="text-slate-500">
                        {n.relation}
                        {n.phone ? ` · ${n.phone}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title={t("nav.savings")}>
            {m.savingsAccounts.length === 0 ? (
              <Empty>{t("members.noAccounts")}</Empty>
            ) : (
              <Table caption={t("nav.savings")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("savings.accountNo")}</th>
                    <th className={thClass}>{t("savings.openedOn")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("savings.rate")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("savings.balance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {m.savingsAccounts.map((a) => (
                    <tr key={a.id}>
                      <td className={tdClass}>
                        <Link className="font-medium underline" to={`/savings/${a.id}`}>
                          {formatNo("S", a.accountNo, locale)}
                        </Link>
                      </td>
                      <td className={tdClass}>
                        <DateText iso={a.openedOn} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        {formatPercent(a.interestRate, locale)}
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={a.balance} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {isManager(role) && m.status === "ACTIVE" && <OpenAccountForm memberId={m.id} />}
          </Card>

          <Card
            title={t("nav.loans")}
            actions={
              isManager(role) && m.status === "ACTIVE" ? (
                <Link
                  to={`/loans/new?memberId=${m.id}`}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white"
                >
                  {t("loans.new")}
                </Link>
              ) : undefined
            }
          >
            {m.loans.length === 0 ? (
              <Empty>{t("members.noLoans")}</Empty>
            ) : (
              <Table caption={t("nav.loans")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("loans.loanNo")}</th>
                    <th className={thClass}>{t("loans.disbursedOn")}</th>
                    <th className={thClass}>{t("loans.method")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("loans.principal")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("loans.outstanding")}</th>
                    <th className={thClass}>{t("common.status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {m.loans.map((l) => (
                    <tr key={l.id}>
                      <td className={tdClass}>
                        <Link className="font-medium underline" to={`/loans/${l.id}`}>
                          {formatNo("L", l.loanNo, locale)}
                        </Link>
                      </td>
                      <td className={tdClass}>
                        <DateText iso={l.disbursedOn} />
                      </td>
                      <td className={tdClass}>{t(`loans.methods.${l.method}`)}</td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={l.principal} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={l.principalOutstanding} />
                      </td>
                      <td className={tdClass}>
                        <Badge tone={l.status === "ACTIVE" ? "blue" : "slate"}>
                          {t(`status.${l.status}`)}
                        </Badge>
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
