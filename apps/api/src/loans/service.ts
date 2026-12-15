import { z } from "zod";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import type { Prisma } from "../generated/prisma/client";
import { ACCOUNT_CODES } from "../ledger/accounts";
import { postJournal } from "../ledger/journal";
import { daysBetween, dbDateToIso, isoToDbDate, todayDbDate, todayIso } from "../lib/dates";
import { formatNo } from "../lib/format";
import { amountSchema, isoDateSchema, pageSchema, ratePercentSchema } from "../lib/inputs";
import { isoDate, money, percent } from "../lib/serialize";
import { DateError } from "../utils/bs-date";
import { buildSchedule, scheduleTotals, type ScheduleItem } from "./schedule";

const MAX_PRINCIPAL = 99_99_99_999_00n; // just under Rs 100 crore

const loanTermsShape = {
  principal: amountSchema.refine((paisa) => paisa <= MAX_PRINCIPAL, "is too large"),
  interestRate: ratePercentSchema,
  termMonths: z.number().int().min(1).max(120),
  method: z.enum(["FLAT", "DECLINING"]),
  disbursedOn: isoDateSchema.optional(),
};

export const previewLoanSchema = z.object(loanTermsShape);

export const createLoanSchema = z.object({
  ...loanTermsShape,
  memberId: z.uuid(),
  purpose: z
    .string()
    .trim()
    .max(200)
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
});

export const repaymentSchema = z.object({
  amount: amountSchema,
  date: isoDateSchema.optional(),
});

export const listLoansSchema = pageSchema.extend({
  status: z.enum(["ACTIVE", "CLOSED"]).optional(),
  search: z.string().trim().max(100).optional(),
  memberId: z.uuid().optional(),
});

type LoanTerms = Pick<
  z.output<typeof previewLoanSchema>,
  "principal" | "interestRate" | "termMonths" | "method"
> & {
  disbursedOn?: string;
};

function scheduleFor(terms: LoanTerms): { disbursedOn: Date; items: ScheduleItem[] } {
  const disbursedOn = isoToDbDate(terms.disbursedOn ?? todayIso());
  if (disbursedOn.getTime() > todayDbDate().getTime()) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
      { field: "disbursedOn", message: "cannot be in the future" },
    ]);
  }
  try {
    const items = buildSchedule({
      principal: terms.principal,
      rateBp: terms.interestRate,
      termMonths: terms.termMonths,
      method: terms.method,
      disbursedOn,
    });
    return { disbursedOn, items };
  } catch (error) {
    if (error instanceof DateError) {
      throw new HttpError(
        400,
        "LOAN_TERM_OUT_OF_RANGE",
        "The last installment would fall beyond the supported calendar (BS 2090). Choose a shorter term.",
      );
    }
    throw error;
  }
}

function serializeScheduleItem(item: ScheduleItem) {
  return {
    number: item.number,
    dueDate: isoDate(item.dueDate),
    principalDue: money(item.principalDue),
    interestDue: money(item.interestDue),
    totalDue: money(item.principalDue + item.interestDue),
  };
}

/** Show the repayment schedule for a loan that has not been created yet. */
export function previewLoan(input: z.output<typeof previewLoanSchema>) {
  const { items } = scheduleFor(input);
  const totals = scheduleTotals(items);
  return {
    totalPrincipal: money(totals.principal),
    totalInterest: money(totals.interest),
    totalPayable: money(totals.total),
    installments: items.map(serializeScheduleItem),
  };
}

export async function createLoan(input: z.output<typeof createLoanSchema>, userId: string) {
  const { disbursedOn, items } = scheduleFor(input);

  return prisma.$transaction(async (tx) => {
    const member = await tx.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new HttpError(404, "NOT_FOUND", "Member not found");
    if (member.status !== "ACTIVE")
      throw new HttpError(409, "MEMBER_INACTIVE", "This member is inactive");

    const entry = await postJournal(tx, {
      date: disbursedOn,
      description: `Loan disbursement to ${member.fullName} (M-${String(member.memberNo).padStart(4, "0")})`,
      source: "LOAN",
      createdById: userId,
      lines: [
        { account: ACCOUNT_CODES.LOANS_RECEIVABLE, debit: input.principal },
        { account: ACCOUNT_CODES.CASH, credit: input.principal },
      ],
    });

    const loan = await tx.loan.create({
      data: {
        memberId: member.id,
        principal: input.principal,
        interestRateBp: input.interestRate,
        termMonths: input.termMonths,
        method: input.method,
        purpose: input.purpose ?? null,
        disbursedOn,
        principalOutstanding: input.principal,
        journalEntryId: entry.id,
        createdById: userId,
        installments: {
          create: items.map((item) => ({
            number: item.number,
            dueDate: item.dueDate,
            principalDue: item.principalDue,
            interestDue: item.interestDue,
          })),
        },
      },
    });
    return { id: loan.id, loanNo: loan.loanNo };
  });
}

type InstallmentRow = {
  number: number;
  dueDate: Date;
  principalDue: bigint;
  interestDue: bigint;
  principalPaid: bigint;
  interestPaid: bigint;
};

function installmentStatus(
  row: InstallmentRow,
  today: Date,
): "PAID" | "PARTIAL" | "OVERDUE" | "UPCOMING" {
  const paid = row.principalPaid + row.interestPaid;
  const due = row.principalDue + row.interestDue;
  if (paid >= due) return "PAID";
  if (row.dueDate.getTime() < today.getTime()) return "OVERDUE";
  return paid > 0n ? "PARTIAL" : "UPCOMING";
}

function summarize(installments: InstallmentRow[], today: Date) {
  let outstanding = 0n;
  let overdue = 0n;
  let overdueCount = 0;
  let oldestOverdue: Date | null = null;
  let nextDue: InstallmentRow | null = null;

  for (const row of installments) {
    const remaining = row.principalDue + row.interestDue - row.principalPaid - row.interestPaid;
    if (remaining <= 0n) continue;
    outstanding += remaining;
    if (row.dueDate.getTime() < today.getTime()) {
      overdue += remaining;
      overdueCount++;
      oldestOverdue ??= row.dueDate;
    } else {
      nextDue ??= row;
    }
  }
  return {
    outstandingTotal: outstanding,
    overdueAmount: overdue,
    overdueCount,
    oldestOverdue,
    daysOverdue: oldestOverdue ? daysBetween(oldestOverdue, today) : 0,
    nextDue,
  };
}

export async function getLoan(id: string, today: Date = todayDbDate()) {
  const loan = await prisma.loan.findUnique({
    where: { id },
    include: {
      member: { select: { id: true, memberNo: true, fullName: true, fullNameNe: true } },
      installments: { orderBy: { number: "asc" } },
      payments: {
        orderBy: [{ date: "asc" }, { createdAt: "asc" }],
        include: {
          createdBy: { select: { fullName: true } },
          journalEntry: { select: { entryNo: true } },
        },
      },
    },
  });
  if (!loan) throw new HttpError(404, "NOT_FOUND", "Loan not found");

  const summary = summarize(loan.installments, today);
  const scheduled = scheduleTotals(loan.installments);

  return {
    id: loan.id,
    loanNo: loan.loanNo,
    member: loan.member,
    principal: money(loan.principal),
    interestRate: percent(loan.interestRateBp),
    termMonths: loan.termMonths,
    method: loan.method,
    purpose: loan.purpose,
    disbursedOn: isoDate(loan.disbursedOn),
    status: loan.status,
    closedOn: loan.closedOn ? isoDate(loan.closedOn) : null,
    principalOutstanding: money(loan.principalOutstanding),
    totalInterest: money(scheduled.interest),
    totalPayable: money(scheduled.total),
    outstandingTotal: money(summary.outstandingTotal),
    overdueAmount: money(summary.overdueAmount),
    overdueCount: summary.overdueCount,
    daysOverdue: summary.daysOverdue,
    nextDue: summary.nextDue
      ? {
          number: summary.nextDue.number,
          dueDate: isoDate(summary.nextDue.dueDate),
          amount: money(
            summary.nextDue.principalDue +
              summary.nextDue.interestDue -
              summary.nextDue.principalPaid -
              summary.nextDue.interestPaid,
          ),
        }
      : null,
    installments: loan.installments.map((row) => ({
      ...serializeScheduleItem(row),
      principalPaid: money(row.principalPaid),
      interestPaid: money(row.interestPaid),
      balance: money(row.principalDue + row.interestDue - row.principalPaid - row.interestPaid),
      status: installmentStatus(row, today),
    })),
    payments: loan.payments.map((payment) => ({
      id: payment.id,
      date: isoDate(payment.date),
      amount: money(payment.amount),
      principalPaid: money(payment.principalPaid),
      interestPaid: money(payment.interestPaid),
      journalEntryNo: payment.journalEntry.entryNo,
      receivedBy: payment.createdBy.fullName,
    })),
  };
}

export async function listLoans(
  query: z.output<typeof listLoansSchema>,
  today: Date = todayDbDate(),
) {
  const { status, search, memberId, page, pageSize } = query;
  const where: Prisma.LoanWhereInput = {
    ...(status && { status }),
    ...(memberId && { memberId }),
    ...(search && {
      OR: [
        { member: { fullName: { contains: search, mode: "insensitive" } } },
        { member: { fullNameNe: { contains: search } } },
        ...(/^\d{1,9}$/.test(search)
          ? [{ loanNo: Number(search) }, { member: { memberNo: Number(search) } }]
          : []),
      ],
    }),
  };

  const [total, rows] = await Promise.all([
    prisma.loan.count({ where }),
    prisma.loan.findMany({
      where,
      include: {
        member: { select: { id: true, memberNo: true, fullName: true, fullNameNe: true } },
        installments: {
          select: {
            number: true,
            dueDate: true,
            principalDue: true,
            interestDue: true,
            principalPaid: true,
            interestPaid: true,
          },
        },
      },
      orderBy: { loanNo: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    items: rows.map((loan) => {
      const summary = summarize(loan.installments, today);
      return {
        id: loan.id,
        loanNo: loan.loanNo,
        member: loan.member,
        principal: money(loan.principal),
        principalOutstanding: money(loan.principalOutstanding),
        interestRate: percent(loan.interestRateBp),
        termMonths: loan.termMonths,
        method: loan.method,
        status: loan.status,
        disbursedOn: isoDate(loan.disbursedOn),
        overdueAmount: money(summary.overdueAmount),
        daysOverdue: summary.daysOverdue,
      };
    }),
  };
}

export async function repayLoan(params: {
  loanId: string;
  amount: bigint;
  date?: string;
  userId: string;
}) {
  const { loanId, amount, userId } = params;
  const date = isoToDbDate(params.date ?? todayIso());
  if (date.getTime() > todayDbDate().getTime()) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
      { field: "date", message: "cannot be in the future" },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    // Lock the loan so two repayments cannot be applied to the same installment at once.
    await tx.$queryRaw`SELECT id FROM loans WHERE id = ${loanId} FOR UPDATE`;

    const loan = await tx.loan.findUnique({
      where: { id: loanId },
      include: { member: true, installments: { orderBy: { number: "asc" } } },
    });
    if (!loan) throw new HttpError(404, "NOT_FOUND", "Loan not found");
    if (loan.status !== "ACTIVE")
      throw new HttpError(409, "LOAN_CLOSED", "This loan is already fully repaid");
    if (date.getTime() < loan.disbursedOn.getTime()) {
      throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
        { field: "date", message: "cannot be before the loan was disbursed" },
      ]);
    }

    const outstanding = summarize(loan.installments, date).outstandingTotal;
    if (amount > outstanding) {
      throw new HttpError(
        409,
        "AMOUNT_EXCEEDS_OUTSTANDING",
        "The payment is more than the loan still owes",
        {
          outstanding: money(outstanding),
        },
      );
    }

    // Pay the oldest installment first, interest before principal.
    let remaining = amount;
    let principalPaid = 0n;
    let interestPaid = 0n;
    let fullyRepaid = true;
    for (const row of loan.installments) {
      const interestOwed = row.interestDue - row.interestPaid;
      const principalOwed = row.principalDue - row.principalPaid;
      const payInterest = remaining < interestOwed ? remaining : interestOwed;
      remaining -= payInterest;
      const payPrincipal = remaining < principalOwed ? remaining : principalOwed;
      remaining -= payPrincipal;

      if (payInterest > 0n || payPrincipal > 0n) {
        await tx.loanInstallment.update({
          where: { loanId_number: { loanId, number: row.number } },
          data: {
            interestPaid: { increment: payInterest },
            principalPaid: { increment: payPrincipal },
          },
        });
        principalPaid += payPrincipal;
        interestPaid += payInterest;
      }
      if (interestOwed - payInterest > 0n || principalOwed - payPrincipal > 0n) fullyRepaid = false;
    }

    const entry = await postJournal(tx, {
      date,
      description: `Loan repayment ${formatNo("L", loan.loanNo)} (${loan.member.fullName})`,
      source: "LOAN",
      createdById: userId,
      lines: [
        { account: ACCOUNT_CODES.CASH, debit: amount },
        ...(principalPaid > 0n
          ? [{ account: ACCOUNT_CODES.LOANS_RECEIVABLE, credit: principalPaid }]
          : []),
        ...(interestPaid > 0n
          ? [{ account: ACCOUNT_CODES.LOAN_INTEREST_INCOME, credit: interestPaid }]
          : []),
      ],
    });

    const payment = await tx.loanPayment.create({
      data: {
        loanId,
        date,
        amount,
        principalPaid,
        interestPaid,
        journalEntryId: entry.id,
        createdById: userId,
      },
    });
    const updated = await tx.loan.update({
      where: { id: loanId },
      data: {
        principalOutstanding: { decrement: principalPaid },
        ...(fullyRepaid && { status: "CLOSED" as const, closedOn: date }),
      },
      select: { principalOutstanding: true, status: true },
    });

    return {
      id: payment.id,
      amount: money(amount),
      principalPaid: money(principalPaid),
      interestPaid: money(interestPaid),
      date: dbDateToIso(date),
      principalOutstanding: money(updated.principalOutstanding),
      status: updated.status,
      journalEntryNo: entry.entryNo,
    };
  });
}
