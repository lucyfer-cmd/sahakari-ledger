import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { http } from "../api/http";
import { fromNepaliDigits } from "../lib/nepali-numerals";
import { BsDateInput, todayIso } from "./BsDateInput";
import { Alert, Button, Card, Field, inputClass, useErrorText } from "./ui";

const AMOUNT = /^\d{1,13}(\.\d{1,2})?$/;

/** An amount + date (+ optional note) form that posts to the API: deposits, withdrawals, repayments. */
export function MoneyForm(props: {
  title: string;
  submitLabel: string;
  path: string;
  /** Query keys to refresh after a successful save. */
  refresh: string[][];
  withNote?: boolean;
  variant?: "primary" | "secondary";
  /** Show the amount the person might want to pay, as a one-click suggestion. */
  suggestion?: { label: string; amount: string };
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const errorText = useErrorText();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);

  const normalizedAmount = fromNepaliDigits(amount).trim();

  const save = useMutation({
    mutationFn: () =>
      http.post(props.path, {
        amount: normalizedAmount,
        date,
        ...(note.trim() && { note: note.trim() }),
      }),
    onSuccess: async () => {
      setAmount("");
      setNote("");
      setTouched(false);
      setSaved(true);
      await Promise.all(props.refresh.map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });

  const amountOk = AMOUNT.test(normalizedAmount) && Number(normalizedAmount) > 0;

  return (
    <Card title={props.title}>
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          setSaved(false);
          if (amountOk && date) save.mutate();
        }}
      >
        <Field
          id={`${props.path}-amount`}
          label={t("common.amount")}
          error={touched && !amountOk ? t("common.amountInvalid") : undefined}
        >
          <input
            id={`${props.path}-amount`}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-invalid={touched && !amountOk ? true : undefined}
            className={inputClass}
          />
        </Field>
        {props.suggestion && (
          <button
            type="button"
            className="text-xs font-medium text-slate-700 underline"
            onClick={() => setAmount(props.suggestion?.amount ?? "")}
          >
            {props.suggestion.label}
          </button>
        )}
        <BsDateInput
          id={`${props.path}-date`}
          label={t("common.date")}
          value={date}
          onChange={setDate}
        />
        {props.withNote && (
          <Field id={`${props.path}-note`} label={t("common.note")}>
            <input
              id={`${props.path}-note`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={200}
              className={inputClass}
            />
          </Field>
        )}
        {save.isError && <Alert tone="error">{errorText(save.error)}</Alert>}
        {saved && !save.isError && <Alert tone="success">{t("common.saved")}</Alert>}
        <Button type="submit" variant={props.variant ?? "primary"} disabled={save.isPending}>
          {save.isPending ? t("common.saving") : props.submitLabel}
        </Button>
      </form>
    </Card>
  );
}
