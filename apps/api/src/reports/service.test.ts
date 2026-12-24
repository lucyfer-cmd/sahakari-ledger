import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());
const findManySavingsTx = vi.hoisted(() => vi.fn());
const findManyLoanPayment = vi.hoisted(() => vi.fn());

vi.mock("../db/prisma", () => ({
  prisma: {
    $queryRaw: queryRaw,
    savingsTransaction: { findMany: findManySavingsTx },
    loanPayment: { findMany: findManyLoanPayment },
  },
}));

import { AGING_BUCKETS, bucketFor, dailyCollection, trialBalance } from "./service";

describe("bucketFor", () => {
  it("classifies overdue day counts into standard NRB-style aging buckets", () => {
    expect(AGING_BUCKETS).toEqual(["1-30", "31-60", "61-90", "90+"]);
    expect(bucketFor(1)).toBe("1-30");
    expect(bucketFor(30)).toBe("1-30");
    expect(bucketFor(31)).toBe("31-60");
    expect(bucketFor(60)).toBe("31-60");
    expect(bucketFor(61)).toBe("61-90");
    expect(bucketFor(90)).toBe("61-90");
    expect(bucketFor(91)).toBe("90+");
  });
});

describe("trialBalance", () => {
  beforeEach(() => {
    queryRaw.mockReset();
  });

  it("summarizes assets, liabilities, income, expenses and surplus", async () => {
    queryRaw.mockResolvedValue([
      {
        code: "1010",
        name: "Cash in Hand",
        nameNe: "नगद मौज्दात",
        type: "ASSET",
        debit: 150_000n,
        credit: 20_000n,
      },
      {
        code: "2010",
        name: "Member Savings Deposits",
        nameNe: "सदस्य बचत निक्षेप",
        type: "LIABILITY",
        debit: 0n,
        credit: 100_000n,
      },
      {
        code: "4010",
        name: "Interest Income on Loans",
        nameNe: "ऋणको ब्याज आम्दानी",
        type: "INCOME",
        debit: 0n,
        credit: 40_000n,
      },
      {
        code: "5010",
        name: "Interest Expense on Savings",
        nameNe: "बचतमा ब्याज खर्च",
        type: "EXPENSE",
        debit: 10_000n,
        credit: 0n,
      },
    ]);

    const report = await trialBalance("2026-12-24");

    expect(report.balanced).toBe(true);
    expect(report.totalDebit).toBe("1400.00");
    expect(report.totalCredit).toBe("1400.00");
    expect(report.summary).toEqual({
      assets: "1300.00",
      liabilities: "1000.00",
      equity: "0.00",
      income: "400.00",
      expenses: "100.00",
      surplus: "300.00",
    });
  });
});

describe("dailyCollection", () => {
  beforeEach(() => {
    findManySavingsTx.mockReset();
    findManyLoanPayment.mockReset();
  });

  it("computes counter deposits, withdrawals, loan repayments and net cash", async () => {
    const member = { memberNo: 1, fullName: "Sita Sharma", fullNameNe: null };
    findManySavingsTx.mockResolvedValue([
      {
        id: "tx-1",
        type: "DEPOSIT",
        amount: 200_000n,
        account: { accountNo: 5, member },
        createdBy: { fullName: "Cashier" },
      },
      {
        id: "tx-2",
        type: "WITHDRAWAL",
        amount: 50_000n,
        account: { accountNo: 5, member },
        createdBy: { fullName: "Accountant" },
      },
    ]);
    findManyLoanPayment.mockResolvedValue([
      {
        id: "pay-1",
        amount: 110_000n,
        principalPaid: 100_000n,
        interestPaid: 10_000n,
        loan: { loanNo: 2, member },
        createdBy: { fullName: "Cashier" },
      },
    ]);

    const report = await dailyCollection("2026-12-24");

    expect(report.totals).toEqual({
      deposits: "2000.00",
      withdrawals: "500.00",
      loanPrincipal: "1000.00",
      loanInterest: "100.00",
      loanRepayments: "1100.00",
      netCash: "2600.00",
    });
  });
});
