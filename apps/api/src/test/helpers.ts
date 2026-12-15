import bcrypt from "bcryptjs";
import request from "supertest";
import { expect } from "vitest";
import { createApp } from "../app";
import { signToken } from "../auth/token";
import { prisma } from "../db/prisma";
import { ensureChartOfAccounts } from "../ledger/accounts";
import { adToDbDate, dbDateToIso, todayDbDate } from "../lib/dates";
import type { Role } from "../auth/roles";

export const hasDatabase = Boolean(process.env.TEST_DATABASE_URL);

export const api = () => request(createApp());

const TABLES = [
  "interest_run_items",
  "interest_runs",
  "loan_payments",
  "loan_installments",
  "loans",
  "savings_transactions",
  "savings_accounts",
  "journal_lines",
  "journal_entries",
  "ledger_accounts",
  "nominees",
  "members",
  "users",
];

/** Empty every table and restore the standard chart of accounts. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`);
  await ensureChartOfAccounts(prisma);
}

export interface TestUser {
  id: string;
  email: string;
  role: Role;
  /** Value for the Cookie header. */
  cookie: string;
}

export async function createUser(role: Role, name = role.toLowerCase()): Promise<TestUser> {
  const user = await prisma.user.create({
    data: {
      email: `${name}@coop.test`,
      passwordHash: bcrypt.hashSync("test-password-123", 4),
      fullName: `Test ${name}`,
      role,
    },
  });
  return { id: user.id, email: user.email, role, cookie: `sahakari_token=${signToken(user)}` };
}

/** A date `days` before today (in Nepal) as "YYYY-MM-DD". */
export function daysAgo(days: number): string {
  const today = todayDbDate();
  return dbDateToIso(
    adToDbDate({
      year: today.getUTCFullYear(),
      month: today.getUTCMonth() + 1,
      day: today.getUTCDate() - days,
    }),
  );
}

let memberCounter = 0;

export function memberPayload(overrides: Record<string, unknown> = {}) {
  memberCounter++;
  return {
    fullName: `Member ${memberCounter}`,
    fullNameNe: "सदस्य",
    gender: "FEMALE",
    dateOfBirth: "1990-05-15",
    phone: `98000000${String(memberCounter).padStart(2, "0")}`,
    address: "Biratnagar-5, Morang",
    citizenshipNo: `25-01-70-${String(10000 + memberCounter)}`,
    panNo: "",
    joinedOn: daysAgo(200),
    nominees: [{ fullName: "Nominee One", relation: "Spouse", phone: "9800000000" }],
    ...overrides,
  };
}

export async function createMember(user: TestUser, overrides: Record<string, unknown> = {}) {
  const res = await api()
    .post("/api/members")
    .set("Cookie", user.cookie)
    .send(memberPayload(overrides));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.member as { id: string; memberNo: number };
}

export async function openAccount(
  user: TestUser,
  memberId: string,
  interestRate = "6",
  openedOn = daysAgo(190),
) {
  const res = await api()
    .post("/api/savings/accounts")
    .set("Cookie", user.cookie)
    .send({ memberId, interestRate, openedOn });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.account as { id: string; accountNo: number };
}

export async function deposit(
  user: TestUser,
  accountId: string,
  amount: string,
  date = daysAgo(0),
) {
  const res = await api()
    .post(`/api/savings/accounts/${accountId}/deposit`)
    .set("Cookie", user.cookie)
    .send({ amount, date });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.transaction;
}

export async function seedCash(user: TestUser, amount = "10000000.00") {
  const res = await api()
    .post("/api/ledger/journal")
    .set("Cookie", user.cookie)
    .send({
      date: daysAgo(250),
      description: "Share capital collected",
      lines: [
        { account: "1010", debit: amount },
        { account: "3010", credit: amount },
      ],
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
}
