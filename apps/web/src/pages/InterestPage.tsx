import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http } from "../api/http";
import type { InterestResult, InterestRun } from "../api/types";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import {
  Alert,
  Button,
  Card,
  DateText,
  Empty,
  Money,
  PageHeader,
  QueryBoundary,
  Stat,
  Table,
  numClass,
  tdClass,
  thClass,
  useErrorText,
} from "../components/ui";
import { addDaysIso } from "../lib/dates";
import { formatInteger, formatNo, formatPercent, useLocale } from "../lib/format";

export default function InterestPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const client = useQueryClient();
  const errorText = useErrorText();
  const runs = useQuery({
    queryKey: ["interest-runs"],
    queryFn: () =>
      http.get<{ runs: InterestRun[] }>("/api/savings/interest/runs").then((r) => r.runs),
  });

  const [from, setFrom] = useState("");
  const [to, setTo] = useState(addDaysIso(todayIso(), -1));
  const [preview, setPreview] = useState<InterestResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [posted, setPosted] = useState<InterestResult | null>(null);

  // Suggest the period right after the last posted one.
  useEffect(() => {
    if (!from && runs.data) {
      const last = runs.data[0];
      setFrom(last ? addDaysIso(last.to, 1) : addDaysIso(todayIso(), -30));
    }
  }, [runs.data, from]);

  const run = useMutation({
    mutationFn: (mode: "preview" | "post") =>
      http
        .post<{ result: InterestResult }>(`/api/savings/interest/${mode}`, { from, to })
        .then((r) => ({ mode, result: r.result })),
    onSuccess: async ({ mode, result }) => {
      if (mode === "preview") {
        setPreview(result);
        setPosted(null);
      } else {
        setPosted(result);
        setPreview(null);
        setConfirming(false);
        await Promise.all(
          ["interest-runs", "savings", "savings-account", "dashboard", "members", "member"].map(
            (key) => client.invalidateQueries({ queryKey: [key] }),
          ),
        );
      }
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("interest.title")}
        subtitle={t("interest.subtitle")}
        actions={
          <Link
            to="/savings"
            className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-800 ring-1 ring-slate-300"
          >
            {t("common.back")}
          </Link>
        }
      />

      <Card title={t("interest.period")}>
        <form
          className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
          onSubmit={(event) => {
            event.preventDefault();
            setConfirming(false);
            run.mutate("preview");
          }}
        >
          <BsDateInput
            id="interest-from"
            label={t("common.from")}
            value={from}
            onChange={(v) => {
              setFrom(v);
              setPreview(null);
            }}
          />
          <BsDateInput
            id="interest-to"
            label={t("common.to")}
            value={to}
            onChange={(v) => {
              setTo(v);
              setPreview(null);
            }}
          />
          <Button type="submit" className="sm:mt-6" disabled={!from || !to || run.isPending}>
            {t("interest.preview")}
          </Button>
        </form>
        <p className="mt-3 text-xs text-slate-500">{t("interest.method")}</p>
        {run.isError && (
          <div className="mt-3">
            <Alert tone="error">{errorText(run.error)}</Alert>
          </div>
        )}
      </Card>

      {posted && (
        <Alert tone="success">
          {t("interest.posted", {
            entry: formatNo("J", posted.journalEntryNo ?? 0, locale),
            count: posted.accountsCount,
          })}
        </Alert>
      )}

      {preview && (
        <Card title={t("interest.result")}>
          {preview.items.length === 0 ? (
            <Empty>{t("interest.nothing")}</Empty>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
                <Stat label={t("interest.gross")} value={<Money value={preview.grossTotal} />} />
                <Stat
                  label={t("interest.tds", { rate: formatPercent(preview.tdsRate, locale) })}
                  value={<Money value={preview.tdsTotal} />}
                />
                <Stat label={t("interest.net")} value={<Money value={preview.netTotal} />} />
                <Stat
                  label={t("interest.accounts")}
                  value={formatInteger(preview.accountsCount, locale)}
                />
              </div>
              <Table caption={t("interest.result")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("savings.accountNo")}</th>
                    <th className={thClass}>{t("savings.member")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("savings.rate")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.gross")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.tdsShort")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.net")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.items.map((item) => (
                    <tr key={item.accountId}>
                      <td className={tdClass}>{formatNo("S", item.accountNo, locale)}</td>
                      <td className={tdClass}>
                        {locale === "ne" && item.memberNameNe ? item.memberNameNe : item.memberName}
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        {formatPercent(item.interestRate, locale)}
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={item.gross} symbol={false} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={item.tds} symbol={false} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={item.net} symbol={false} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {confirming ? (
                <Alert tone="warn">
                  <p className="mb-3">{t("interest.confirm")}</p>
                  <div className="flex gap-2">
                    <Button disabled={run.isPending} onClick={() => run.mutate("post")}>
                      {t("interest.postNow")}
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirming(false)}>
                      {t("common.cancel")}
                    </Button>
                  </div>
                </Alert>
              ) : (
                <Button onClick={() => setConfirming(true)}>{t("interest.post")}</Button>
              )}
            </div>
          )}
        </Card>
      )}

      <Card title={t("interest.history")}>
        <QueryBoundary query={runs}>
          {(data) =>
            data.length === 0 ? (
              <Empty>{t("interest.noRuns")}</Empty>
            ) : (
              <Table caption={t("interest.history")}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("common.from")}</th>
                    <th className={thClass}>{t("common.to")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.accounts")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.gross")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.tdsShort")}</th>
                    <th className={`${thClass} ${numClass}`}>{t("interest.net")}</th>
                    <th className={thClass}>{t("ledger.entryNo")}</th>
                    <th className={thClass}>{t("common.by")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td className={tdClass}>
                        <DateText iso={r.from} />
                      </td>
                      <td className={tdClass}>
                        <DateText iso={r.to} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        {formatInteger(r.accountsCount, locale)}
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={r.grossTotal} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={r.tdsTotal} />
                      </td>
                      <td className={`${tdClass} ${numClass}`}>
                        <Money value={r.netTotal} />
                      </td>
                      <td className={tdClass}>{formatNo("J", r.journalEntryNo, locale)}</td>
                      <td className={tdClass}>{r.postedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )
          }
        </QueryBoundary>
      </Card>
    </div>
  );
}
