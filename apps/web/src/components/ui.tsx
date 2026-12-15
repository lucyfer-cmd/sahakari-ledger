import type { UseQueryResult } from "@tanstack/react-query";
import type { ParseKeys } from "i18next";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../api/client";
import type { MemberRef } from "../api/types";
import { formatAmount, formatDate, formatInteger, useLocale } from "../lib/format";

/* ---------- layout ---------- */

export function PageHeader(props: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3 print:mb-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">{props.title}</h1>
        {props.subtitle && <p className="mt-1 text-sm text-slate-600">{props.subtitle}</p>}
      </div>
      {props.actions && (
        <div className="flex flex-wrap items-center gap-2 print:hidden">{props.actions}</div>
      )}
    </div>
  );
}

export function Card(props: {
  title?: string;
  children: ReactNode;
  className?: string;
  actions?: ReactNode;
}) {
  return (
    <section
      className={`rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${props.className ?? ""}`}
    >
      {(props.title || props.actions) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {props.title && <h2 className="text-base font-semibold text-slate-900">{props.title}</h2>}
          {props.actions}
        </div>
      )}
      {props.children}
    </section>
  );
}

export function Stat(props: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "warn";
}) {
  return (
    <div
      className={`rounded-xl p-4 shadow-sm ring-1 ${props.tone === "warn" ? "bg-amber-50 ring-amber-200" : "bg-white ring-slate-200"}`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{props.label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{props.value}</p>
      {props.hint && <p className="mt-1 text-xs text-slate-500">{props.hint}</p>}
    </div>
  );
}

/* ---------- controls ---------- */

type Variant = "primary" | "secondary" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-slate-900 text-white hover:bg-slate-800",
  secondary: "bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
};

export function Button({
  variant = "primary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`}
    />
  );
}

export const inputClass =
  "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm " +
  "focus:border-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 " +
  "aria-[invalid=true]:border-red-500 disabled:bg-slate-100";

export function Field(props: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={props.className}>
      <label htmlFor={props.id} className="mb-1 block text-sm font-medium text-slate-700">
        {props.label}
      </label>
      {props.children}
      {props.hint && !props.error && <p className="mt-1 text-xs text-slate-500">{props.hint}</p>}
      {props.error && (
        <p id={`${props.id}-error`} className="mt-1 text-sm text-red-600">
          {props.error}
        </p>
      )}
    </div>
  );
}

export function Alert(props: {
  tone?: "error" | "success" | "info" | "warn";
  children: ReactNode;
}) {
  const tones = {
    error: "bg-red-50 text-red-800 ring-red-200",
    success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    info: "bg-sky-50 text-sky-800 ring-sky-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
  };
  return (
    <div
      role={props.tone === "error" ? "alert" : "status"}
      className={`rounded-lg px-4 py-3 text-sm ring-1 ${tones[props.tone ?? "info"]}`}
    >
      {props.children}
    </div>
  );
}

export function Badge(props: {
  tone?: "green" | "amber" | "red" | "slate" | "blue";
  children: ReactNode;
}) {
  const tones = {
    green: "bg-emerald-100 text-emerald-800",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-800",
    slate: "bg-slate-100 text-slate-700",
    blue: "bg-sky-100 text-sky-800",
  };
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tones[props.tone ?? "slate"]}`}
    >
      {props.children}
    </span>
  );
}

/* ---------- tables ---------- */

export function Table(props: { children: ReactNode; caption?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max text-left text-sm">
        {props.caption && <caption className="sr-only">{props.caption}</caption>}
        {props.children}
      </table>
    </div>
  );
}
export const thClass =
  "whitespace-nowrap border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500";
export const tdClass = "whitespace-nowrap border-b border-slate-100 px-3 py-2 text-slate-800";
export const numClass = "text-right tabular-nums";

export function Pagination(props: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const pages = Math.max(1, Math.ceil(props.total / props.pageSize));
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 print:hidden">
      <span>
        {t("common.records", { count: props.total, total: formatInteger(props.total, locale) })}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          disabled={props.page <= 1}
          onClick={() => props.onChange(props.page - 1)}
        >
          {t("common.previous")}
        </Button>
        <span>
          {t("common.pageOf", {
            page: formatInteger(props.page, locale),
            pages: formatInteger(pages, locale),
          })}
        </span>
        <Button
          variant="secondary"
          disabled={props.page >= pages}
          onClick={() => props.onChange(props.page + 1)}
        >
          {t("common.next")}
        </Button>
      </div>
    </div>
  );
}

/* ---------- data state ---------- */

/** Turns an API failure into a message in the current language. */
export function useErrorText() {
  const { t, i18n } = useTranslation();
  const locale = useLocale();
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      const key = `errors.${error.code}`;
      if (i18n.exists(key)) {
        const details = (error.details ?? {}) as Record<string, unknown>;
        const money = (name: string) =>
          typeof details[name] === "string" ? formatAmount(details[name] as string, locale) : "";
        return t(key as ParseKeys, {
          balance: money("balance"),
          outstanding: money("outstanding"),
        });
      }
    }
    return t("errors.GENERIC");
  };
}

export function QueryBoundary<T>(props: {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  if (props.query.isPending) {
    return (
      <p role="status" className="py-8 text-center text-slate-500">
        {t("common.loading")}
      </p>
    );
  }
  if (props.query.isError) {
    return (
      <Alert tone="error">
        {errorText(props.query.error)}{" "}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => void props.query.refetch()}
        >
          {t("common.retry")}
        </button>
      </Alert>
    );
  }
  return <>{props.children(props.query.data)}</>;
}

export function Empty(props: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-slate-500">{props.children}</p>;
}

/* ---------- values ---------- */

export function Money(props: { value: string; symbol?: boolean; className?: string }) {
  const locale = useLocale();
  return (
    <span className={`whitespace-nowrap tabular-nums ${props.className ?? ""}`}>
      {formatAmount(props.value, locale, { symbol: props.symbol ?? true })}
    </span>
  );
}

export function DateText(props: { iso: string; long?: boolean }) {
  const locale = useLocale();
  return (
    <span className="tabular-nums">
      {formatDate(props.iso, locale, props.long ? "long" : "short")}
    </span>
  );
}

export function memberLabel(
  member: Pick<MemberRef, "fullName" | "fullNameNe">,
  locale: "en" | "ne",
): string {
  return locale === "ne" && member.fullNameNe ? member.fullNameNe : member.fullName;
}
