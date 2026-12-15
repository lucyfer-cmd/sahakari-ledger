import { useTranslation } from "react-i18next";
import type { InstallmentStatus, ScheduleRow } from "../api/types";
import { formatInteger, useLocale } from "../lib/format";
import { Badge, DateText, Money, Table, numClass, tdClass, thClass } from "./ui";

type Row = ScheduleRow & {
  status?: InstallmentStatus;
  principalPaid?: string;
  interestPaid?: string;
  balance?: string;
};

const tones = { PAID: "green", PARTIAL: "amber", OVERDUE: "red", UPCOMING: "slate" } as const;

/** A repayment schedule. Shows progress columns when the rows carry payment information. */
export function ScheduleTable({ rows }: { rows: Row[] }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const tracked = rows.some((row) => row.status);
  return (
    <Table caption={t("loans.schedule")}>
      <thead>
        <tr>
          <th className={thClass}>#</th>
          <th className={thClass}>{t("loans.dueDate")}</th>
          <th className={`${thClass} ${numClass}`}>{t("loans.principalDue")}</th>
          <th className={`${thClass} ${numClass}`}>{t("loans.interestDue")}</th>
          <th className={`${thClass} ${numClass}`}>{t("loans.installment")}</th>
          {tracked && <th className={`${thClass} ${numClass}`}>{t("loans.balanceDue")}</th>}
          {tracked && <th className={thClass}>{t("common.status")}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.number}>
            <td className={tdClass}>{formatInteger(row.number, locale)}</td>
            <td className={tdClass}>
              <DateText iso={row.dueDate} />
            </td>
            <td className={`${tdClass} ${numClass}`}>
              <Money value={row.principalDue} symbol={false} />
            </td>
            <td className={`${tdClass} ${numClass}`}>
              <Money value={row.interestDue} symbol={false} />
            </td>
            <td className={`${tdClass} ${numClass} font-medium`}>
              <Money value={row.totalDue} symbol={false} />
            </td>
            {tracked && (
              <td className={`${tdClass} ${numClass}`}>
                <Money value={row.balance ?? "0"} symbol={false} />
              </td>
            )}
            {tracked && row.status && (
              <td className={tdClass}>
                <Badge tone={tones[row.status]}>{t(`loans.installmentStatus.${row.status}`)}</Badge>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
