import { z } from "zod";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import type { Prisma } from "../generated/prisma/client";
import { isoToDbDate, todayDbDate } from "../lib/dates";
import { amountSchema, isoDateSchema, pageSchema } from "../lib/inputs";
import { isoDate, money } from "../lib/serialize";
import { postJournal } from "./journal";

export const listJournalSchema = pageSchema.extend({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  source: z.enum(["MANUAL", "SAVINGS", "LOAN", "INTEREST"]).optional(),
});

const manualLineSchema = z
  .object({
    account: z.string().trim().min(1, "is required"),
    debit: amountSchema.optional(),
    credit: amountSchema.optional(),
  })
  .refine((line) => (line.debit === undefined) !== (line.credit === undefined), {
    message: "enter either a debit or a credit amount",
  });

export const manualJournalSchema = z.object({
  date: isoDateSchema,
  description: z.string().trim().min(3, "is required").max(200),
  lines: z.array(manualLineSchema).min(2, "needs at least two lines").max(30),
});

export async function listLedgerAccounts() {
  const accounts = await prisma.ledgerAccount.findMany({ orderBy: { code: "asc" } });
  return accounts.map((account) => ({
    id: account.id,
    code: account.code,
    name: account.name,
    nameNe: account.nameNe,
    type: account.type,
  }));
}

export async function listJournalEntries(query: z.output<typeof listJournalSchema>) {
  const { from, to, source, page, pageSize } = query;
  const where: Prisma.JournalEntryWhereInput = {
    ...(source && { source }),
    ...((from || to) && {
      date: { ...(from && { gte: isoToDbDate(from) }), ...(to && { lte: isoToDbDate(to) }) },
    }),
  };

  const [total, rows] = await Promise.all([
    prisma.journalEntry.count({ where }),
    prisma.journalEntry.findMany({
      where,
      orderBy: [{ date: "desc" }, { entryNo: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        createdBy: { select: { fullName: true } },
        lines: {
          include: { account: { select: { code: true, name: true, nameNe: true } } },
          orderBy: { id: "asc" },
        },
      },
    }),
  ]);

  return {
    total,
    page,
    pageSize,
    items: rows.map((entry) => ({
      id: entry.id,
      entryNo: entry.entryNo,
      date: isoDate(entry.date),
      description: entry.description,
      source: entry.source,
      createdBy: entry.createdBy.fullName,
      totalAmount: money(entry.lines.reduce((sum, line) => sum + line.debit, 0n)),
      lines: entry.lines.map((line) => ({
        accountCode: line.account.code,
        accountName: line.account.name,
        accountNameNe: line.account.nameNe,
        debit: money(line.debit),
        credit: money(line.credit),
      })),
    })),
  };
}

export async function createManualEntry(
  input: z.output<typeof manualJournalSchema>,
  userId: string,
) {
  const date = isoToDbDate(input.date);
  if (date.getTime() > todayDbDate().getTime()) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some fields are invalid", [
      { field: "date", message: "cannot be in the future" },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const entry = await postJournal(tx, {
      date,
      description: input.description,
      source: "MANUAL",
      createdById: userId,
      lines: input.lines.map((line) => ({
        account: line.account,
        debit: line.debit,
        credit: line.credit,
      })),
    });
    return { id: entry.id, entryNo: entry.entryNo };
  });
}
