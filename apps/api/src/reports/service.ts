import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import { daysBetween, isoToDbDate, todayDbDate, todayIso } from "../lib/dates";
import { toBigInt } from "../lib/math";
import { isoDate, money } from "../lib/serialize";

interface TrialRow {
  code: string;
  name: string;
  nameNe: string;
  type: string;
  debit: unknown;
  credit: unknown;
}

/** Every ledger account with its total debits and credits up to a date. */
export async function trialBalance(asOf: string = todayIso()) {
  const rows = await prisma.$queryRaw<TrialRow[]>(Prisma.sql`
    SELECT a.code, a.name, a.name_ne AS "nameNe", a.type::text AS type,
           COALESCE(SUM(l.debit), 0)::bigint AS debit,
           COALESCE(SUM(l.credit), 0)::bigint AS credit
    FROM ledger_accounts a
    LEFT JOIN (
      SELECT jl.account_id, jl.debit, jl.credit
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.entry_id
      WHERE je.date <= ${asOf}::date
    ) l ON l.account_id = a.id
    GROUP BY a.id, a.code, a.name, a.name_ne, a.type
    ORDER BY a.code
  `);

  let totalDebit = 0n;
  let totalCredit = 0n;
  const typeTotals = { ASSET: 0n, LIABILITY: 0n, EQUITY: 0n, INCOME: 0n, EXPENSE: 0n };
  const accounts = rows.map((row) => {
    const debit = toBigInt(row.debit);
    const credit = toBigInt(row.credit);
    const net = debit - credit;
    const debitBalance = net > 0n ? net : 0n;
    const creditBalance = net < 0n ? -net : 0n;
    totalDebit += debitBalance;
    totalCredit += creditBalance;
    // Assets and expenses normally carry debit balances; the rest credit balances.
    const normal = row.type === "ASSET" || row.type === "EXPENSE" ? net : -net;
    if (row.type in typeTotals) typeTotals[row.type as keyof typeof typeTotals] += normal;
    return {
      code: row.code,
      name: row.name,
      nameNe: row.nameNe,
      type: row.type,
      debit: money(debit),
      credit: money(credit),
      debitBalance: money(debitBalance),
      creditBalance: money(creditBalance),
    };
  });

  const {
    ASSET: assets,
    LIABILITY: liabilities,
    EQUITY: equity,
    INCOME: income,
    EXPENSE: expenses,
  } = typeTotals;

  return {
    asOf,
    accounts,
    totalDebit: money(totalDebit),
    totalCredit: money(totalCredit),
    balanced: totalDebit === totalCredit,
    summary: {
      assets: money(assets),
      liabilities: money(liabilities),
      equity: money(equity),
      income: money(income),
      expenses: money(expenses),
      surplus: money(income - expenses),
    },
  };
}

/** Everything collected or paid out across the counter on one day. */
export async function dailyCollection(date: string = todayIso()) {
  const day = isoToDbDate(date);

  const [savings, repayments] = await Promise.all([
    prisma.savingsTransaction.findMany({
      where: { date: day, type: { in: ["DEPOSIT", "WITHDRAWAL"] } },
      orderBy: { createdAt: "asc" },
      include: {
        account: {
          select: {
            accountNo: true,
            member: { select: { memberNo: true, fullName: true, fullNameNe: true } },
          },
        },
        createdBy: { select: { fullName: true } },
      },
    }),
    prisma.loanPayment.findMany({
      where: { date: day },
      orderBy: { createdAt: "asc" },
      include: {
        loan: {
          select: {
            loanNo: true,
            member: { select: { memberNo: true, fullName: true, fullNameNe: true } },
          },
        },
        createdBy: { select: { fullName: true } },
      },
    }),
  ]);

  const deposits = savings
    .filter((row) => row.type === "DEPOSIT")
    .reduce((sum, row) => sum + row.amount, 0n);
  const withdrawals = savings
    .filter((row) => row.type === "WITHDRAWAL")
    .reduce((sum, row) => sum + row.amount, 0n);
  const principal = repayments.reduce((sum, row) => sum + row.principalPaid, 0n);
  const interest = repayments.reduce((sum, row) => sum + row.interestPaid, 0n);

  return {
    date,
    totals: {
      deposits: money(deposits),
      withdrawals: money(withdrawals),
      loanPrincipal: money(principal),
      loanInterest: money(interest),
      loanRepayments: money(principal + interest),
      netCash: money(deposits + principal + interest - withdrawals),
    },
    savings: savings.map((row) => ({
      id: row.id,
      type: row.type,
      amount: money(row.amount),
      accountNo: row.account.accountNo,
      member: row.account.member,
      receivedBy: row.createdBy.fullName,
    })),
    repayments: repayments.map((row) => ({
      id: row.id,
      amount: money(row.amount),
      principalPaid: money(row.principalPaid),
      interestPaid: money(row.interestPaid),
      loanNo: row.loan.loanNo,
      member: row.loan.member,
      receivedBy: row.createdBy.fullName,
    })),
  };
}

interface AgingRow {
  loanId: string;
  overdue: unknown;
  installments: unknown;
  oldestDue: string;
}

export const AGING_BUCKETS = ["1-30", "31-60", "61-90", "90+"] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

export function bucketFor(days: number): AgingBucket {
  if (days <= 30) return "1-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  return "90+";
}

/** Active loans with instalments past their due date, grouped by how late they are. */
export async function loanAging(today: Date = todayDbDate()) {
  const todayText = isoDate(today);
  const rows = await prisma.$queryRaw<AgingRow[]>(Prisma.sql`
    SELECT li.loan_id AS "loanId",
           SUM(li.principal_due + li.interest_due - li.principal_paid - li.interest_paid)::bigint AS overdue,
           COUNT(*)::int AS installments,
           to_char(MIN(li.due_date), 'YYYY-MM-DD') AS "oldestDue"
    FROM loan_installments li
    JOIN loans l ON l.id = li.loan_id
    WHERE l.status = 'ACTIVE'
      AND li.due_date < ${todayText}::date
      AND (li.principal_paid < li.principal_due OR li.interest_paid < li.interest_due)
    GROUP BY li.loan_id
  `);

  const loans = await prisma.loan.findMany({
    where: { id: { in: rows.map((row) => row.loanId) } },
    include: {
      member: { select: { memberNo: true, fullName: true, fullNameNe: true, phone: true } },
    },
  });
  const loanById = new Map(loans.map((loan) => [loan.id, loan]));

  const items = rows
    .map((row) => {
      const loan = loanById.get(row.loanId);
      if (!loan) return null;
      const daysOverdue = daysBetween(isoToDbDate(row.oldestDue), today);
      return {
        loanId: loan.id,
        loanNo: loan.loanNo,
        member: loan.member,
        principalOutstanding: money(loan.principalOutstanding),
        overdueAmount: money(toBigInt(row.overdue)),
        overdueAmountPaisa: toBigInt(row.overdue),
        overdueInstallments: Number(row.installments),
        oldestDueDate: row.oldestDue,
        daysOverdue,
        bucket: bucketFor(daysOverdue),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.daysOverdue - a.daysOverdue);

  const buckets = AGING_BUCKETS.map((bucket) => {
    const inBucket = items.filter((item) => item.bucket === bucket);
    return {
      bucket,
      loans: inBucket.length,
      amount: money(inBucket.reduce((sum, item) => sum + item.overdueAmountPaisa, 0n)),
    };
  });

  return {
    asOf: todayText,
    totalOverdue: money(items.reduce((sum, item) => sum + item.overdueAmountPaisa, 0n)),
    buckets,
    items: items.map(({ overdueAmountPaisa: _paisa, ...item }) => item),
  };
}

export async function memberStatement(memberId: string) {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    include: {
      nominees: true,
      savingsAccounts: {
        orderBy: { accountNo: "asc" },
        include: { transactions: { orderBy: [{ date: "asc" }, { createdAt: "asc" }] } },
      },
      loans: {
        orderBy: { loanNo: "asc" },
        include: {
          payments: { orderBy: [{ date: "asc" }, { createdAt: "asc" }] },
          installments: true,
        },
      },
    },
  });
  if (!member) throw new HttpError(404, "NOT_FOUND", "Member not found");

  const today = todayDbDate();
  return {
    generatedOn: isoDate(today),
    member: {
      id: member.id,
      memberNo: member.memberNo,
      fullName: member.fullName,
      fullNameNe: member.fullNameNe,
      phone: member.phone,
      address: member.address,
      citizenshipNo: member.citizenshipNo,
      joinedOn: isoDate(member.joinedOn),
      status: member.status,
      nominees: member.nominees.map((nominee) => ({
        fullName: nominee.fullName,
        relation: nominee.relation,
      })),
    },
    savingsAccounts: member.savingsAccounts.map((account) => {
      let running = 0n;
      return {
        accountNo: account.accountNo,
        balance: money(account.balance),
        transactions: account.transactions.map((row) => {
          running += row.type === "WITHDRAWAL" ? -row.amount : row.amount;
          return {
            date: isoDate(row.date),
            type: row.type,
            amount: money(row.amount),
            balanceAfter: money(running),
            note: row.note,
          };
        }),
      };
    }),
    loans: member.loans.map((loan) => {
      const overdue = loan.installments
        .filter((row) => row.dueDate.getTime() < today.getTime())
        .reduce(
          (sum, row) =>
            sum + (row.principalDue + row.interestDue - row.principalPaid - row.interestPaid),
          0n,
        );
      return {
        loanNo: loan.loanNo,
        status: loan.status,
        principal: money(loan.principal),
        principalOutstanding: money(loan.principalOutstanding),
        disbursedOn: isoDate(loan.disbursedOn),
        overdueAmount: money(overdue),
        payments: loan.payments.map((row) => ({
          date: isoDate(row.date),
          amount: money(row.amount),
          principalPaid: money(row.principalPaid),
          interestPaid: money(row.interestPaid),
        })),
      };
    }),
  };
}

/** Headline numbers for the dashboard. */
export async function dashboardSummary(today: Date = todayDbDate()) {
  const todayText = isoDate(today);
  const [members, savings, loans, activeLoans, deposits, repayments, aging, recent] =
    await Promise.all([
      prisma.member.count({ where: { status: "ACTIVE" } }),
      prisma.savingsAccount.aggregate({ _sum: { balance: true }, _count: true }),
      prisma.loan.aggregate({
        where: { status: "ACTIVE" },
        _sum: { principalOutstanding: true },
        _count: true,
      }),
      prisma.loan.count({ where: { status: "ACTIVE" } }),
      prisma.savingsTransaction.aggregate({
        where: { date: today, type: "DEPOSIT" },
        _sum: { amount: true },
      }),
      prisma.loanPayment.aggregate({ where: { date: today }, _sum: { amount: true } }),
      loanAging(today),
      prisma.journalEntry.findMany({
        orderBy: [{ date: "desc" }, { entryNo: "desc" }],
        take: 6,
        include: { lines: { select: { debit: true } } },
      }),
    ]);

  const overdueLoans = aging.items.length;
  return {
    asOf: todayText,
    activeMembers: members,
    savingsAccounts: savings._count,
    totalSavings: money(savings._sum.balance ?? 0n),
    activeLoans,
    loansOutstanding: money(loans._sum.principalOutstanding ?? 0n),
    overdueLoans,
    overdueAmount: aging.totalOverdue,
    todayDeposits: money(deposits._sum.amount ?? 0n),
    todayRepayments: money(repayments._sum.amount ?? 0n),
    recentEntries: recent.map((entry) => ({
      id: entry.id,
      entryNo: entry.entryNo,
      date: isoDate(entry.date),
      description: entry.description,
      source: entry.source,
      amount: money(entry.lines.reduce((sum, line) => sum + line.debit, 0n)),
    })),
  };
}
