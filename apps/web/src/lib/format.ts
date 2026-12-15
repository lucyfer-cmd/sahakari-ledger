import { useTranslation } from "react-i18next";
import {
  adToBs,
  formatBsDate,
  formatBsDateLong,
  formatBsDateLongNe,
  parseAdDate,
  type BsDate,
} from "./bs-date";
import { formatNpr, parseNpr } from "./money";
import { toNepaliDigits } from "./nepali-numerals";

export type Locale = "en" | "ne";

/** "1234.5" -> "Rs. 1,234.50" / "रू १,२३४.५०". Amounts arrive from the API as exact decimal strings. */
export function formatAmount(
  value: string,
  locale: Locale,
  options: { symbol?: boolean } = {},
): string {
  return formatNpr(parseNpr(value), { locale, symbol: options.symbol ?? true });
}

/** 7 -> "M-0007" / "M-०००७" */
export function formatNo(prefix: "M" | "S" | "L" | "J", number: number, locale: Locale): string {
  const text = `${prefix}-${String(number).padStart(4, "0")}`;
  return locale === "ne" ? toNepaliDigits(text) : text;
}

/** Bikram Sambat date for an AD "YYYY-MM-DD". short: 2083-08-23, long: 23 Mangsir 2083. */
export function formatDate(iso: string, locale: Locale, style: "short" | "long" = "short"): string {
  let bs: BsDate;
  try {
    bs = adToBs(parseAdDate(iso));
  } catch {
    return iso;
  }
  if (style === "long") return locale === "ne" ? formatBsDateLongNe(bs) : formatBsDateLong(bs);
  const text = formatBsDate(bs);
  return locale === "ne" ? toNepaliDigits(text) : text;
}

export function formatPercent(value: string, locale: Locale): string {
  const text = `${Number(value)}%`;
  return locale === "ne" ? toNepaliDigits(text) : text;
}

export function formatInteger(value: number | string, locale: Locale): string {
  return locale === "ne" ? toNepaliDigits(String(value)) : String(value);
}

/** The interface language as "en" | "ne". */
export function useLocale(): Locale {
  const { i18n } = useTranslation();
  return i18n.resolvedLanguage === "ne" ? "ne" : "en";
}
