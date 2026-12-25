import { describe, expect, it } from "vitest";
import { isoToDbDate } from "../lib/dates";
import {
  installmentStatus,
  previewLoan,
  previewLoanSchema,
  summarizeInstallments,
} from "./service";

describe("installmentStatus", () => {
  const today = isoToDbDate("2026-12-17");

  it("marks fully settled installments as PAID regardless of due date", () => {
    expect(
      installmentStatus(
        {
          number: 1,
          dueDate: isoToDbDate("2026-11-01"),
          principalDue: 5000n,
          interestDue: 500n,
          principalPaid: 5000n,
          interestPaid: 500n,
        },
        today,
      ),
    ).toBe("PAID");
  });

  it("marks unpaid past-due installments as OVERDUE even when partially paid", () => {
    expect(
      installmentStatus(
        {
          number: 1,
          dueDate: isoToDbDate("2026-12-10"),
          principalDue: 5000n,
          interestDue: 500n,
          principalPaid: 1000n,
          interestPaid: 500n,
        },
        today,
      ),
    ).toBe("OVERDUE");
  });

  it("distinguishes PARTIAL and UPCOMING for installments due today or later", () => {
    const base = {
      number: 2,
      dueDate: today,
      principalDue: 5000n,
      interestDue: 500n,
    };
    expect(installmentStatus({ ...base, principalPaid: 0n, interestPaid: 200n }, today)).toBe(
      "PARTIAL",
    );
    expect(installmentStatus({ ...base, principalPaid: 0n, interestPaid: 0n }, today)).toBe(
      "UPCOMING",
    );
  });
});

describe("summarizeInstallments", () => {
  const today = isoToDbDate("2026-12-17");

  it("aggregates outstanding, overdue count, days overdue and next due installment", () => {
    const summary = summarizeInstallments(
      [
        {
          number: 1,
          dueDate: isoToDbDate("2026-10-17"),
          principalDue: 10_000n,
          interestDue: 1_000n,
          principalPaid: 10_000n,
          interestPaid: 1_000n,
        },
        {
          number: 2,
          dueDate: isoToDbDate("2026-11-17"),
          principalDue: 10_000n,
          interestDue: 1_000n,
          principalPaid: 0n,
          interestPaid: 1_000n,
        },
        {
          number: 3,
          dueDate: isoToDbDate("2026-12-25"),
          principalDue: 10_000n,
          interestDue: 1_000n,
          principalPaid: 0n,
          interestPaid: 0n,
        },
      ],
      today,
    );

    expect(summary.outstandingTotal).toBe(21_000n);
    expect(summary.overdueAmount).toBe(10_000n);
    expect(summary.overdueCount).toBe(1);
    expect(summary.daysOverdue).toBe(30);
    expect(summary.nextDue?.number).toBe(3);
  });
});

describe("previewLoan", () => {
  it("computes serialized totals and monthly installments", () => {
    const input = previewLoanSchema.parse({
      principal: "12000",
      interestRate: "12",
      termMonths: 12,
      method: "FLAT",
      disbursedOn: "2026-12-09",
    });
    const preview = previewLoan(input);

    expect(preview.totalPrincipal).toBe("12000.00");
    expect(preview.totalInterest).toBe("1440.00");
    expect(preview.totalPayable).toBe("13440.00");
    expect(preview.installments).toHaveLength(12);
    expect(preview.installments[0]).toMatchObject({
      number: 1,
      principalDue: "1000.00",
      interestDue: "120.00",
      totalDue: "1120.00",
    });
  });

  it("rejects terms that push the final installment past BS 2090", () => {
    const input = previewLoanSchema.parse({
      principal: "10000",
      interestRate: "10",
      termMonths: 120,
      method: "FLAT",
      disbursedOn: "2026-12-09",
    });

    expect(() => previewLoan(input)).toThrowError(/beyond the supported calendar/);
  });
});
