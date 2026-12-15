import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { http, query } from "../api/http";
import type { JournalEntry, LedgerAccount, Page } from "../api/types";
import { BsDateInput } from "../components/BsDateInput";
import {
  Badge,
  Button,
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
  numClass,
  tdClass,
  thClass,
} from "../components/ui";
import { formatNo, useLocale } from "../lib/format";

const sourceTone = { MANUAL: "amber", SAVINGS: "green", LOAN: "blue", INTEREST: "slate" } as const;

function Journal() {
  const { t } = useTranslation();
  const locale = useLocale();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const entries = useQuery({
    queryKey: ["journal", { from, to, source, page }],
    queryFn: () =>
      http.get<Page<JournalEntry>>(`/api/ledger/journal${query({ from, to, source, page })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <Card>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <BsDateInput
          id="journal-from"
          label={t("common.from")}
          value={from}
          onChange={(v) => {
            setFrom(v);
            setPage(1);
          }}
        />
        <BsDateInput
          id="journal-to"
          label={t("common.to")}
          value={to}
          onChange={(v) => {
            setTo(v);
            setPage(1);
          }}
        />
        <Field id="journal-source" label={t("ledger.source")}>
          <select
            id="journal-source"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">{t("common.all")}</option>
            {(["MANUAL", "SAVINGS", "LOAN", "INTEREST"] as const).map((s) => (
              <option key={s} value={s}>
                {t(`ledger.sources.${s}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <QueryBoundary query={entries}>
        {(data) =>
          data.items.length === 0 ? (
            <Empty>{t("ledger.none")}</Empty>
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {data.items.map((entry) => (
                  <li key={entry.id}>
                    <details className="group py-2">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <span className="w-16 font-medium">
                          {formatNo("J", entry.entryNo, locale)}
                        </span>
                        <span className="w-24 tabular-nums text-slate-600">
                          <DateText iso={entry.date} />
                        </span>
                        <span className="min-w-0 flex-1">{entry.description}</span>
                        <Badge tone={sourceTone[entry.source]}>
                          {t(`ledger.sources.${entry.source}`)}
                        </Badge>
                        <span className="w-32 text-right font-medium">
                          <Money value={entry.totalAmount} />
                        </span>
                      </summary>
                      <div className="mt-2 rounded-lg bg-slate-50 p-3">
                        <Table caption={`${t("ledger.entryNo")} ${entry.entryNo}`}>
                          <thead>
                            <tr>
                              <th className={thClass}>{t("ledger.account")}</th>
                              <th className={`${thClass} ${numClass}`}>{t("ledger.debit")}</th>
                              <th className={`${thClass} ${numClass}`}>{t("ledger.credit")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {entry.lines.map((line, index) => (
                              <tr key={index}>
                                <td className={tdClass}>
                                  {line.accountCode} ·{" "}
                                  {locale === "ne" ? line.accountNameNe : line.accountName}
                                </td>
                                <td className={`${tdClass} ${numClass}`}>
                                  {Number(line.debit) > 0 ? (
                                    <Money value={line.debit} symbol={false} />
                                  ) : (
                                    ""
                                  )}
                                </td>
                                <td className={`${tdClass} ${numClass}`}>
                                  {Number(line.credit) > 0 ? (
                                    <Money value={line.credit} symbol={false} />
                                  ) : (
                                    ""
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </Table>
                        <p className="mt-2 text-xs text-slate-500">
                          {t("ledger.recordedBy", { name: entry.createdBy })}
                        </p>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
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
  );
}

function Chart() {
  const { t } = useTranslation();
  const locale = useLocale();
  const accounts = useQuery({
    queryKey: ["ledger-accounts"],
    queryFn: () =>
      http.get<{ accounts: LedgerAccount[] }>("/api/ledger/accounts").then((r) => r.accounts),
  });
  return (
    <Card>
      <QueryBoundary query={accounts}>
        {(rows) => (
          <Table caption={t("ledger.chart")}>
            <thead>
              <tr>
                <th className={thClass}>{t("ledger.code")}</th>
                <th className={thClass}>{t("ledger.accountName")}</th>
                <th className={thClass}>{t("ledger.type")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className={tdClass}>{a.code}</td>
                  <td className={tdClass}>{locale === "ne" ? a.nameNe : a.name}</td>
                  <td className={tdClass}>
                    <Badge>{t(`ledger.types.${a.type}`)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </QueryBoundary>
    </Card>
  );
}

export default function LedgerPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"journal" | "chart">("journal");
  return (
    <div>
      <PageHeader
        title={t("nav.ledger")}
        subtitle={t("ledger.subtitle")}
        actions={
          <Link
            to="/ledger/new"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            {t("ledger.newEntry")}
          </Link>
        }
      />
      <div role="tablist" className="mb-4 flex gap-2">
        {(["journal", "chart"] as const).map((name) => (
          <Button
            key={name}
            role="tab"
            aria-selected={tab === name}
            variant={tab === name ? "primary" : "secondary"}
            onClick={() => setTab(name)}
          >
            {t(`ledger.tabs.${name}`)}
          </Button>
        ))}
      </div>
      {tab === "journal" ? <Journal /> : <Chart />}
    </div>
  );
}
