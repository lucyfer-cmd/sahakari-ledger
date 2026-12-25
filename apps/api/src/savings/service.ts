import { z } from "zod";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import type { Prisma } from "../generated/prisma/client";
import { ACCOUNT_CODES } from "../ledger/accounts";
import { postJournal, type Tx } from "../ledger/journal";
import { dbDateToIso, isoToDbDate, todayIso } from "../lib/dates";
import { formatNo } from "../lib/format";
import { assertNotFuture } from "../lib/guards";
import {
  amountSchema,
  isoDateSchema,
  optionalText,
  pageSchema,
  ratePercentSchema,
} from "../lib/inputs";
import { parseNumberSearch } from "../lib/search";
import { isoDate, money, percent } from "../lib/serialize";
import { calculateInterest, calculateTds, type BalanceChange } from "./interest";

export const listAccountsSchema = pageSchema.extend({
  search: z.string().trim().max(100).optional(),
  memberId: z.uuid().optional(),
});

export const openAccountSchema = z.object({
  memberId: z.uuid(),
  interestRate: ratePercentSchema,
  openedOn: isoDateSchema.optional(),
});

export const transactionSchema = z.object({
  amount: amountSchema,
  date: isoDateSchema.optional(),
  note: optionalText(200),
});

export const interestPeriodSchema = z.object({
  from: isoDateSchema,
  to: isoDateSchema,
});

function accountLabel(accountNo: number, memberName: string) {
  return `${formatNo("S", accountNo)} (${memberName})`;
}

/** Interest is locked once posted: nothing may be dated on or before the last posted period. */
async function assertPeriodOpen(tx: Tx, date: Date) {
  const closed = await tx.interestRun.findFirst({
    where: { toDate: { gte: date } },
    orderBy: { toDate: "desc" },
  });
  if (closed) {
    throw new HttpError(
      409,
      "PERIOD_CLOSED",
      `Interest has been posted up to ${dbDateToIso(closed.toDate)}. Transactions on or before that date are locked.`,
    );
  }
}

export async function listSavingsAccounts(query: z.output<typeof listAccountsSchema>) {
  const { search, memberId, page, pageSize } = query;
  const parsedNo = search ? parseNumberSearch(search) : null;
  const numberMatches: Prisma.SavingsAccountWhereInput[] = parsedNo
    ? [
        ...(!parsedNo.prefix || parsedNo.prefix === "S" ? [{ accountNo: parsedNo.number }] : []),
        ...(!parsedNo.prefix || parsedNo.prefix === "M"
          ? [{ member: { memberNo: parsedNo.number } }]
          : []),
      ]
    : [];
  const where: Prisma.SavingsAccountWhereInput = {
    ...(memberId && { memberId }),
    ...(search && {
      OR: [
        { member: { fullName: { contains: search, mode: "insensitive" } } },
        { member: { fullNameNe: { contains: search } } },
        ...numberMatches,
      ],
    }),
  };

  const [total, rows] = await Promise.all([
    prisma.savingsAccount.count({ where }),
    prisma.savingsAccount.findMany({
      where,
      include: {
        member: { select: { id: true, memberNo: true, fullName: true, fullNameNe: true } },
      },
      orderBy: { accountNo: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    items: rows.map((account) => ({
      id: account.id,
      accountNo: account.accountNo,
      member: account.member,
      balance: money(account.balance),
      interestRate: percent(account.interestRateBp),
      openedOn: isoDate(account.openedOn),
    })),
  };
}

export async function getSavingsAccount(id: string) {
  const account = await prisma.savingsAccount.findUnique({
    where: { id },
    include: {
      member: {
        select: { id: true, memberNo: true, fullName: true, fullNameNe: true, status: true },
      },
      transactions: {
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        include: {
          createdBy: { select: { fullName: true } },
          journalEntry: { select: { entryNo: true } },
        },
      },
    },
  });
  if (!account) throw new HttpError(404, "NOT_FOUND", "Savings account not found");

  let running = 0n;
  const transactions = account.transactions.map((tx) => {
    running += tx.type === "WITHDRAWAL" ? -tx.amount : tx.amount;
    return {
      id: tx.id,
      type: tx.type,
      amount: money(tx.amount),
      date: isoDate(tx.date),
      note: tx.note,
      balanceAfter: money(running),
      journalEntryNo: tx.journalEntry.entryNo,
      createdBy: tx.createdBy.fullName,
    };
  });

  return {
    id: account.id,
    accountNo: account.accountNo,
    member: account.member,
    balance: money(account.balance),
    interestRate: percent(account.interestRateBp),
    openedOn: isoDate(account.openedOn),
    transactions,
  };
}

export async function openSavingsAccount(input: z.output<typeof openAccountSchema>) {
  const openedOn = isoToDbDate(input.openedOn ?? todayIso());
  assertNotFuture(openedOn, "openedOn");

  return prisma.$transaction(async (tx) => {
    const member = await tx.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new HttpError(404, "NOT_FOUND", "Member not found");
    if (member.status !== "ACTIVE")
      throw new HttpError(409, "MEMBER_INACTIVE", "This member is inactive");
    await assertPeriodOpen(tx, openedOn);

    const account = await tx.savingsAccount.create({
      data: { memberId: member.id, interestRateBp: input.interestRate, openedOn },
    });
    return { id: account.id, accountNo: account.accountNo };
  });
}

async function postSavingsTransaction(params: {
  accountId: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  amount: bigint;
  date?: string;
  note?: string;
  userId: string;
}) {
  const { accountId, type, amount, note, userId } = params;
  const date = isoToDbDate(params.date ?? todayIso());
  assertNotFuture(date);

  return prisma.$transaction(async (tx) => {
    // Lock the account so two simultaneous requests cannot both spend the same money.
    await tx.$queryRaw`SELECT id FROM savings_accounts WHERE id = ${accountId} FOR UPDATE`;

    const account = await tx.savingsAccount.findUnique({
      where: { id: accountId },
      include: { member: true },
    });
    if (!account) throw new HttpError(404, "NOT_FOUND", "Savings account not found");
    if (account.member.status !== "ACTIVE") {
      throw new HttpError(409, "MEMBER_INACTIVE", "This member is inactive");
    }
    if (date.getTime() < account.openedOn.getTime()) {
      throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
        { field: "date", message: "cannot be before the account was opened" },
      ]);
    }
    await assertPeriodOpen(tx, date);

    if (type === "WITHDRAWAL") {
      if (account.balance < amount) {
        throw new HttpError(
          409,
          "INSUFFICIENT_FUNDS",
          "The balance is not enough for this withdrawal",
          {
            balance: money(account.balance),
          },
        );
      }
      const latest = await tx.savingsTransaction.findFirst({
        where: { accountId },
        orderBy: { date: "desc" },
        select: { date: true },
      });
      if (latest && date.getTime() < latest.date.getTime()) {
        throw new HttpError(
          409,
          "BACKDATED_WITHDRAWAL",
          `A withdrawal cannot be dated before the account's latest transaction (${dbDateToIso(latest.date)})`,
        );
      }
    }

    const label = accountLabel(account.accountNo, account.member.fullName);
    const entry = await postJournal(tx, {
      date,
      description: `${type === "DEPOSIT" ? "Deposit" : "Withdrawal"} ${label}`,
      source: "SAVINGS",
      createdById: userId,
      lines:
        type === "DEPOSIT"
          ? [
              { account: ACCOUNT_CODES.CASH, debit: amount },
              { account: ACCOUNT_CODES.SAVINGS_DEPOSITS, credit: amount },
            ]
          : [
              { account: ACCOUNT_CODES.SAVINGS_DEPOSITS, debit: amount },
              { account: ACCOUNT_CODES.CASH, credit: amount },
            ],
    });

    const transaction = await tx.savingsTransaction.create({
      data: {
        accountId,
        type,
        amount,
        date,
        note: note ?? null,
        journalEntryId: entry.id,
        createdById: userId,
      },
    });
    const updated = await tx.savingsAccount.update({
      where: { id: accountId },
      data: { balance: type === "DEPOSIT" ? { increment: amount } : { decrement: amount } },
      select: { balance: true },
    });

    return {
      id: transaction.id,
      type,
      amount: money(amount),
      date: isoDate(date),
      balance: money(updated.balance),
      journalEntryNo: entry.entryNo,
    };
  });
}

export const depositToAccount = (
  params: Omit<Parameters<typeof postSavingsTransaction>[0], "type">,
) => postSavingsTransaction({ ...params, type: "DEPOSIT" });

export const withdrawFromAccount = (
  params: Omit<Parameters<typeof postSavingsTransaction>[0], "type">,
) => postSavingsTransaction({ ...params, type: "WITHDRAWAL" });

/**
 * Work out (and optionally post) interest for every savings account over a period.
 * Posting is all-or-nothing and locked: a period can only be posted once.
 */
export async function runInterest(params: {
  from: string;
  to: string;
  dryRun: boolean;
  userId: string;
}) {
  const fromDate = isoToDbDate(params.from);
  const toDate = isoToDbDate(params.to);
  if (fromDate.getTime() > toDate.getTime()) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
      { field: "to", message: "must not be before the start date" },
    ]);
  }
  assertNotFuture(toDate, "to");

  const tdsRateBp = env.TDS_RATE_BP;

  return prisma.$transaction(async (tx) => {
    const overlapping = await tx.interestRun.findFirst({
      where: { fromDate: { lte: toDate }, toDate: { gte: fromDate } },
    });
    if (overlapping) {
      throw new HttpError(
        409,
        "INTEREST_ALREADY_POSTED",
        `Interest has already been posted for ${dbDateToIso(overlapping.fromDate)} to ${dbDateToIso(overlapping.toDate)}`,
      );
    }

    // Freeze balances while we calculate.
    await tx.$queryRaw`SELECT id FROM savings_accounts ORDER BY id FOR UPDATE`;

    const accounts = await tx.savingsAccount.findMany({
      include: { member: { select: { memberNo: true, fullName: true, fullNameNe: true } } },
      orderBy: { accountNo: "asc" },
    });
    const rows = await tx.savingsTransaction.findMany({
      where: { date: { lte: toDate } },
      select: { accountId: true, type: true, amount: true, date: true },
    });
    const changesByAccount = new Map<string, BalanceChange[]>();
    for (const row of rows) {
      const list = changesByAccount.get(row.accountId) ?? [];
      list.push({ date: row.date, delta: row.type === "WITHDRAWAL" ? -row.amount : row.amount });
      changesByAccount.set(row.accountId, list);
    }

    const items = accounts
      .map((account) => {
        const gross = calculateInterest({
          changes: changesByAccount.get(account.id) ?? [],
          from: fromDate,
          to: toDate,
          rateBp: account.interestRateBp,
        });
        const tds = calculateTds(gross, tdsRateBp);
        return { account, gross, tds, net: gross - tds };
      })
      .filter((item) => item.gross > 0n);

    const totals = items.reduce(
      (sum, item) => ({
        gross: sum.gross + item.gross,
        tds: sum.tds + item.tds,
        net: sum.net + item.net,
      }),
      { gross: 0n, tds: 0n, net: 0n },
    );

    const summary = {
      from: params.from,
      to: params.to,
      tdsRate: percent(tdsRateBp),
      accountsCount: items.length,
      grossTotal: money(totals.gross),
      tdsTotal: money(totals.tds),
      netTotal: money(totals.net),
      items: items.map((item) => ({
        accountId: item.account.id,
        accountNo: item.account.accountNo,
        memberNo: item.account.member.memberNo,
        memberName: item.account.member.fullName,
        memberNameNe: item.account.member.fullNameNe,
        interestRate: percent(item.account.interestRateBp),
        gross: money(item.gross),
        tds: money(item.tds),
        net: money(item.net),
      })),
    };

    if (params.dryRun) return { ...summary, posted: false as const };

    if (items.length === 0) {
      throw new HttpError(400, "NOTHING_TO_POST", "No account earned interest in this period");
    }

    const entry = await postJournal(tx, {
      date: toDate,
      description: `Savings interest ${params.from} to ${params.to} (TDS ${percent(tdsRateBp)}%)`,
      source: "INTEREST",
      createdById: params.userId,
      lines: [
        { account: ACCOUNT_CODES.SAVINGS_INTEREST_EXPENSE, debit: totals.gross },
        ...(totals.net > 0n
          ? [{ account: ACCOUNT_CODES.SAVINGS_DEPOSITS, credit: totals.net }]
          : []),
        ...(totals.tds > 0n ? [{ account: ACCOUNT_CODES.TDS_PAYABLE, credit: totals.tds }] : []),
      ],
    });

    const run = await tx.interestRun.create({
      data: {
        fromDate,
        toDate,
        tdsRateBp,
        grossTotal: totals.gross,
        tdsTotal: totals.tds,
        netTotal: totals.net,
        accountsCount: items.length,
        journalEntryId: entry.id,
        createdById: params.userId,
        items: {
          create: items.map((item) => ({
            accountId: item.account.id,
            gross: item.gross,
            tds: item.tds,
            net: item.net,
          })),
        },
      },
    });

    for (const item of items) {
      if (item.net > 0n) {
        await tx.savingsTransaction.create({
          data: {
            accountId: item.account.id,
            type: "INTEREST",
            amount: item.net,
            date: toDate,
            note: `Interest ${params.from} to ${params.to}: gross ${money(item.gross)}, TDS ${money(item.tds)}`,
            journalEntryId: entry.id,
            interestRunId: run.id,
            createdById: params.userId,
          },
        });
        await tx.savingsAccount.update({
          where: { id: item.account.id },
          data: { balance: { increment: item.net } },
        });
      }
    }

    return { ...summary, posted: true as const, runId: run.id, journalEntryNo: entry.entryNo };
  });
}

export async function listInterestRuns() {
  const runs = await prisma.interestRun.findMany({
    orderBy: { toDate: "desc" },
    include: {
      journalEntry: { select: { entryNo: true } },
      createdBy: { select: { fullName: true } },
    },
  });
  return runs.map((run) => ({
    id: run.id,
    from: isoDate(run.fromDate),
    to: isoDate(run.toDate),
    tdsRate: percent(run.tdsRateBp),
    accountsCount: run.accountsCount,
    grossTotal: money(run.grossTotal),
    tdsTotal: money(run.tdsTotal),
    netTotal: money(run.netTotal),
    journalEntryNo: run.journalEntry.entryNo,
    postedBy: run.createdBy.fullName,
    postedAt: run.createdAt.toISOString(),
  }));
}
