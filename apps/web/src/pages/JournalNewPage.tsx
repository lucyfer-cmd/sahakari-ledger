import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { http } from "../api/http";
import type { LedgerAccount } from "../api/types";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import {
  Alert,
  Button,
  Card,
  Field,
  Money,
  PageHeader,
  inputClass,
  useErrorText,
} from "../components/ui";
import { useLocale } from "../lib/format";
import { parseNpr } from "../lib/money";
import { fromNepaliDigits } from "../lib/nepali-numerals";

interface Line {
  account: string;
  debit: string;
  credit: string;
}
const blankLine = (): Line => ({ account: "", debit: "", credit: "" });
const AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;

const normalizeAmount = (text: string): string => fromNepaliDigits(text).trim();
const toPaisa = (text: string): bigint => {
  const clean = normalizeAmount(text);
  return AMOUNT.test(clean) ? parseNpr(clean) : 0n;
};
const paisaText = (value: bigint): string =>
  `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;

export default function JournalNewPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorText = useErrorText();
  const accounts = useQuery({
    queryKey: ["ledger-accounts"],
    queryFn: () =>
      http.get<{ accounts: LedgerAccount[] }>("/api/ledger/accounts").then((r) => r.accounts),
  });

  const [date, setDate] = useState(todayIso());
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<Line[]>([blankLine(), blankLine()]);

  const update = (index: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));

  const debits = lines.reduce((sum, l) => sum + toPaisa(l.debit), 0n);
  const credits = lines.reduce((sum, l) => sum + toPaisa(l.credit), 0n);
  const lineOk = (l: Line) =>
    Boolean(l.account) && toPaisa(l.debit) > 0n !== toPaisa(l.credit) > 0n;
  const balanced = debits === credits && debits > 0n;
  const ready =
    balanced &&
    lines.length >= 2 &&
    lines.every(lineOk) &&
    description.trim().length >= 3 &&
    Boolean(date);

  const save = useMutation({
    mutationFn: () =>
      http.post("/api/ledger/journal", {
        date,
        description: description.trim(),
        lines: lines.map((l) => ({
          account: l.account,
          ...(toPaisa(l.debit) > 0n
            ? { debit: normalizeAmount(l.debit) }
            : { credit: normalizeAmount(l.credit) }),
        })),
      }),
    onSuccess: async () => {
      await Promise.all(
        ["journal", "dashboard", "report"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      void navigate("/ledger");
    },
  });

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t("ledger.newEntry")} subtitle={t("ledger.newSubtitle")} />
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) save.mutate();
        }}
      >
        <Card>
          <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
            <BsDateInput id="entry-date" label={t("common.date")} value={date} onChange={setDate} />
            <Field id="entry-description" label={t("ledger.description")}>
              <input
                id="entry-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={200}
                className={inputClass}
              />
            </Field>
          </div>
        </Card>

        <Card
          title={t("ledger.lines")}
          actions={
            <Button variant="secondary" onClick={() => setLines((c) => [...c, blankLine()])}>
              {t("ledger.addLine")}
            </Button>
          }
        >
          <div className="space-y-3">
            {lines.map((line, index) => (
              <div
                key={index}
                className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_140px_140px_auto] sm:items-end"
              >
                <Field id={`line-${index}-account`} label={t("ledger.account")}>
                  <select
                    id={`line-${index}-account`}
                    value={line.account}
                    onChange={(e) => update(index, { account: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">{t("ledger.chooseAccount")}</option>
                    {accounts.data?.map((a) => (
                      <option key={a.id} value={a.code}>
                        {a.code} · {locale === "ne" ? a.nameNe : a.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id={`line-${index}-debit`} label={t("ledger.debit")}>
                  <input
                    id={`line-${index}-debit`}
                    inputMode="decimal"
                    value={line.debit}
                    onChange={(e) =>
                      update(index, {
                        debit: e.target.value,
                        credit: e.target.value ? "" : line.credit,
                      })
                    }
                    className={inputClass}
                  />
                </Field>
                <Field id={`line-${index}-credit`} label={t("ledger.credit")}>
                  <input
                    id={`line-${index}-credit`}
                    inputMode="decimal"
                    value={line.credit}
                    onChange={(e) =>
                      update(index, {
                        credit: e.target.value,
                        debit: e.target.value ? "" : line.debit,
                      })
                    }
                    className={inputClass}
                  />
                </Field>
                <Button
                  variant="secondary"
                  disabled={lines.length <= 2}
                  onClick={() => setLines((c) => c.filter((_, i) => i !== index))}
                >
                  {t("common.remove")}
                </Button>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-sm">
            <span>
              {t("ledger.totalDebit")}:{" "}
              <strong>
                <Money value={paisaText(debits)} />
              </strong>
            </span>
            <span>
              {t("ledger.totalCredit")}:{" "}
              <strong>
                <Money value={paisaText(credits)} />
              </strong>
            </span>
            <span
              className={
                balanced ? "font-semibold text-emerald-700" : "font-semibold text-amber-700"
              }
            >
              {balanced ? t("ledger.balanced") : t("ledger.notBalanced")}
              {!balanced && (
                <>
                  {" "}
                  <Money
                    value={paisaText(debits > credits ? debits - credits : credits - debits)}
                  />
                </>
              )}
            </span>
          </div>
        </Card>

        {save.isError && <Alert tone="error">{errorText(save.error)}</Alert>}
        <div className="flex gap-3">
          <Button type="submit" disabled={!ready || save.isPending}>
            {save.isPending ? t("common.saving") : t("ledger.post")}
          </Button>
          <Button variant="secondary" onClick={() => void navigate(-1)}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}
