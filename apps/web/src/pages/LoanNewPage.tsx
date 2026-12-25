import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";
import { http } from "../api/http";
import type { LoanPreview } from "../api/types";
import { BsDateInput, todayIso } from "../components/BsDateInput";
import { MemberPicker } from "../components/MemberPicker";
import { ScheduleTable } from "../components/ScheduleTable";
import {
  Alert,
  Button,
  Card,
  Field,
  Money,
  PageHeader,
  Stat,
  inputClass,
  useErrorText,
} from "../components/ui";
import { fromNepaliDigits } from "../lib/nepali-numerals";

const AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;
const RATE = /^\d{1,3}(\.\d{1,2})?$/;

interface LoanTerms {
  principal: string;
  interestRate: string;
  termMonths: number;
  method: "FLAT" | "DECLINING";
  disbursedOn: string;
}

function hasValidTerms(terms: LoanTerms): boolean {
  return (
    AMOUNT.test(terms.principal) &&
    Number(terms.principal) > 0 &&
    RATE.test(terms.interestRate) &&
    Number.isInteger(terms.termMonths) &&
    terms.termMonths >= 1 &&
    terms.termMonths <= 120 &&
    Boolean(terms.disbursedOn)
  );
}

export default function LoanNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorText = useErrorText();
  const [params] = useSearchParams();

  const [memberId, setMemberId] = useState(params.get("memberId") ?? "");
  const [principal, setPrincipal] = useState("");
  const [rate, setRate] = useState("12");
  const [termMonths, setTermMonths] = useState("12");
  const [method, setMethod] = useState<"FLAT" | "DECLINING">("DECLINING");
  const [purpose, setPurpose] = useState("");
  const [disbursedOn, setDisbursedOn] = useState(todayIso());
  const [touched, setTouched] = useState(false);

  // What is typed right now (used to submit) and a slightly delayed copy (used for the live preview).
  const current = {
    principal: fromNepaliDigits(principal).trim(),
    interestRate: fromNepaliDigits(rate).trim(),
    termMonths: Number(fromNepaliDigits(termMonths).trim()),
    method,
    disbursedOn,
  };
  const termsValid = hasValidTerms(current);
  const terms = useDeferredValue(current);
  const previewable = hasValidTerms(terms);

  const preview = useQuery({
    queryKey: ["loan-preview", terms],
    queryFn: () =>
      http.post<{ preview: LoanPreview }>("/api/loans/preview", terms).then((r) => r.preview),
    enabled: previewable,
    retry: false,
  });

  const create = useMutation({
    mutationFn: () =>
      http.post<{ loan: { id: string } }>("/api/loans", {
        ...terms,
        memberId,
        ...(purpose.trim() && { purpose: purpose.trim() }),
      }),
    onSuccess: async ({ loan }) => {
      await Promise.all(
        ["loans", "member", "members", "dashboard"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      void navigate(`/loans/${loan.id}`);
    },
  });

  const bad = (ok: boolean) => (touched && !ok ? t("common.invalid") : undefined);

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t("loans.new")} subtitle={t("loans.newSubtitle")} />
      <form
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          if (memberId && termsValid) create.mutate();
        }}
      >
        <Card title={t("loans.terms")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <MemberPicker
                id="loan-member"
                label={t("savings.member")}
                value={memberId}
                onChange={setMemberId}
                error={touched && !memberId ? t("loans.chooseMember") : undefined}
              />
            </div>
            <Field
              id="loan-principal"
              label={t("loans.principal")}
              error={bad(AMOUNT.test(principal.trim()) && Number(principal) > 0)}
            >
              <input
                id="loan-principal"
                inputMode="decimal"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              id="loan-rate"
              label={t("savings.ratePercent")}
              error={bad(RATE.test(rate.trim()))}
            >
              <input
                id="loan-rate"
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              id="loan-term"
              label={t("loans.termMonths")}
              error={bad(Number(termMonths) >= 1 && Number(termMonths) <= 120)}
            >
              <input
                id="loan-term"
                inputMode="numeric"
                value={termMonths}
                onChange={(e) => setTermMonths(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              id="loan-method"
              label={t("loans.method")}
              hint={t(`loans.methodHint.${method}`)}
            >
              <select
                id="loan-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as "FLAT" | "DECLINING")}
                className={inputClass}
              >
                <option value="DECLINING">{t("loans.methods.DECLINING")}</option>
                <option value="FLAT">{t("loans.methods.FLAT")}</option>
              </select>
            </Field>
            <BsDateInput
              id="loan-date"
              label={t("loans.disbursedOn")}
              value={disbursedOn}
              onChange={setDisbursedOn}
            />
            <Field id="loan-purpose" label={t("loans.purpose")}>
              <input
                id="loan-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                maxLength={200}
                className={inputClass}
              />
            </Field>
          </div>
        </Card>

        <Card title={t("loans.preview")}>
          {!previewable && <p className="text-sm text-slate-500">{t("loans.previewHint")}</p>}
          {previewable && preview.isPending && (
            <p role="status" className="text-sm text-slate-500">
              {t("common.loading")}
            </p>
          )}
          {previewable && preview.isError && <Alert tone="error">{errorText(preview.error)}</Alert>}
          {previewable && preview.data && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
                <Stat
                  label={t("loans.principal")}
                  value={<Money value={preview.data.totalPrincipal} />}
                />
                <Stat
                  label={t("loans.totalInterest")}
                  value={<Money value={preview.data.totalInterest} />}
                />
                <Stat
                  label={t("loans.totalPayable")}
                  value={<Money value={preview.data.totalPayable} />}
                />
              </div>
              <ScheduleTable rows={preview.data.installments} />
            </div>
          )}
        </Card>

        {create.isError && <Alert tone="error">{errorText(create.error)}</Alert>}
        <div className="flex gap-3">
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? t("common.saving") : t("loans.disburse")}
          </Button>
          <Button variant="secondary" onClick={() => void navigate(-1)}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}
