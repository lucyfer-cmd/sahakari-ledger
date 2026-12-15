import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { http, query } from "../api/http";
import type { MemberDetail, MemberListItem, Page } from "../api/types";
import { formatNo, useLocale } from "../lib/format";
import { Field, inputClass, memberLabel } from "./ui";

/** Search active members by name, phone or number, then choose one. */
export function MemberPicker(props: {
  id: string;
  label: string;
  value: string;
  onChange: (memberId: string) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [search, setSearch] = useState("");
  const results = useQuery({
    queryKey: ["members", "picker", search],
    queryFn: () =>
      http.get<Page<MemberListItem>>(
        `/api/members${query({ search, status: "ACTIVE", pageSize: 20 })}`,
      ),
  });

  // A preselected member (for example from a link) may not be in the search results.
  const selected = useQuery({
    queryKey: ["member", props.value],
    queryFn: () =>
      http.get<{ member: MemberDetail }>(`/api/members/${props.value}`).then((r) => r.member),
    enabled: Boolean(props.value),
  });
  const options = results.data?.items ?? [];
  const extra =
    selected.data && !options.some((m) => m.id === selected.data?.id) ? selected.data : undefined;

  return (
    <div className="space-y-2">
      <Field id={`${props.id}-search`} label={t("members.searchLabel")}>
        <input
          id={`${props.id}-search`}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t("members.searchPlaceholder")}
          className={inputClass}
        />
      </Field>
      <Field id={props.id} label={props.label} error={props.error}>
        <select
          id={props.id}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          aria-invalid={props.error ? true : undefined}
          className={inputClass}
        >
          <option value="">{t("members.choose")}</option>
          {extra && (
            <option value={extra.id}>
              {formatNo("M", extra.memberNo, locale)} · {memberLabel(extra, locale)}
            </option>
          )}
          {options.map((member) => (
            <option key={member.id} value={member.id}>
              {formatNo("M", member.memberNo, locale)} · {memberLabel(member, locale)}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
