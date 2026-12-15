import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  adToBs,
  bsToAd,
  formatAdDate,
  formatBsDate,
  parseAdDate,
  parseBsDate,
  todayAdInNepal,
} from "../lib/bs-date";
import { formatDate, useLocale } from "../lib/format";
import { fromNepaliDigits } from "../lib/nepali-numerals";
import { Field, inputClass } from "./ui";

/** Today's date in Nepal as "YYYY-MM-DD" (Gregorian). */
export function todayIso(): string {
  return formatAdDate(todayAdInNepal());
}

function toBsText(iso: string): string {
  try {
    return formatBsDate(adToBs(parseAdDate(iso)));
  } catch {
    return "";
  }
}

/**
 * A date field that people type in Bikram Sambat (2083-08-23, Nepali digits welcome).
 * The value passed in and out is the Gregorian "YYYY-MM-DD" the API uses, or "" when
 * the text is not yet a valid date.
 */
export function BsDateInput(props: {
  id: string;
  label: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [text, setText] = useState(() => toBsText(props.value));

  // Follow outside changes (for example a "last month" shortcut), but not our own typing.
  useEffect(() => {
    if (props.value && toBsText(props.value) !== text) setText(toBsText(props.value));
  }, [props.value]);

  function handleChange(raw: string) {
    setText(raw);
    const normalised = fromNepaliDigits(raw).trim().replace(/[/.]/g, "-");
    try {
      props.onChange(formatAdDate(bsToAd(parseBsDate(normalised))));
    } catch {
      props.onChange("");
    }
  }

  const typedButInvalid = text.trim() !== "" && !props.value;
  const message = props.error ?? (typedButInvalid ? t("date.invalid") : undefined);

  return (
    <Field
      id={props.id}
      label={t("date.bsLabel", { label: props.label })}
      error={message}
      hint={
        props.value
          ? t("date.equals", { date: formatDate(props.value, locale, "long"), ad: props.value })
          : t("date.hint")
      }
    >
      <input
        id={props.id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="2083-08-23"
        value={text}
        onChange={(event) => handleChange(event.target.value)}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${props.id}-error` : undefined}
        className={inputClass}
      />
    </Field>
  );
}
