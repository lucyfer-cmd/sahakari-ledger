import type { PrismaClient } from "../generated/prisma/client";
import type { AccountType } from "../generated/prisma/enums";

export const ACCOUNT_CODES = {
  CASH: "1010",
  BANK: "1020",
  LOANS_RECEIVABLE: "1100",
  SAVINGS_DEPOSITS: "2010",
  FIXED_DEPOSITS: "2020",
  TDS_PAYABLE: "2030",
  SHARE_CAPITAL: "3010",
  RESERVES: "3020",
  LOAN_INTEREST_INCOME: "4010",
  FEE_INCOME: "4020",
  SAVINGS_INTEREST_EXPENSE: "5010",
  OPERATING_EXPENSE: "5020",
} as const;

interface ChartAccount {
  code: string;
  name: string;
  nameNe: string;
  type: AccountType;
}

/** A standard chart of accounts for a savings and credit cooperative. */
export const DEFAULT_CHART: ChartAccount[] = [
  { code: "1010", name: "Cash in Hand", nameNe: "नगद मौज्दात", type: "ASSET" },
  { code: "1020", name: "Bank Balance", nameNe: "बैंक मौज्दात", type: "ASSET" },
  { code: "1100", name: "Loans to Members", nameNe: "सदस्यलाई ऋण", type: "ASSET" },
  { code: "2010", name: "Member Savings Deposits", nameNe: "सदस्य बचत निक्षेप", type: "LIABILITY" },
  { code: "2020", name: "Fixed Deposits", nameNe: "आवधिक निक्षेप", type: "LIABILITY" },
  { code: "2030", name: "TDS Payable", nameNe: "भुक्तानी दिनुपर्ने कर (TDS)", type: "LIABILITY" },
  { code: "3010", name: "Share Capital", nameNe: "शेयर पुँजी", type: "EQUITY" },
  { code: "3020", name: "Reserve Fund", nameNe: "जगेडा कोष", type: "EQUITY" },
  { code: "4010", name: "Interest Income on Loans", nameNe: "ऋणको ब्याज आम्दानी", type: "INCOME" },
  { code: "4020", name: "Fee Income", nameNe: "शुल्क आम्दानी", type: "INCOME" },
  { code: "5010", name: "Interest Expense on Savings", nameNe: "बचतमा ब्याज खर्च", type: "EXPENSE" },
  { code: "5020", name: "Operating Expenses", nameNe: "सञ्चालन खर्च", type: "EXPENSE" },
];

/** Create (or refresh) the standard accounts. Safe to run repeatedly. */
export async function ensureChartOfAccounts(db: Pick<PrismaClient, "ledgerAccount">) {
  for (const account of DEFAULT_CHART) {
    await db.ledgerAccount.upsert({
      where: { code: account.code },
      update: { name: account.name, nameNe: account.nameNe, type: account.type },
      create: account,
    });
  }
}
