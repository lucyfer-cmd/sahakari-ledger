import type { Prisma } from "../generated/prisma/client";
import type { JournalSource } from "../generated/prisma/enums";
import { HttpError } from "../errors";

export type Tx = Prisma.TransactionClient;

export interface JournalLineInput {
  /** Ledger account code, such as "1010". */
  account: string;
  debit?: bigint;
  credit?: bigint;
}

export interface JournalInput {
  date: Date;
  description: string;
  source: JournalSource;
  createdById: string;
  lines: JournalLineInput[];
}

/** The rules of double-entry bookkeeping. Throws a 400 describing the first broken rule. */
export function validateJournalLines(lines: JournalLineInput[]): void {
  if (lines.length < 2) {
    throw new HttpError(400, "INVALID_ENTRY", "A journal entry needs at least two lines");
  }

  let debits = 0n;
  let credits = 0n;
  for (const [index, line] of lines.entries()) {
    const debit = line.debit ?? 0n;
    const credit = line.credit ?? 0n;
    if (debit < 0n || credit < 0n) {
      throw new HttpError(400, "INVALID_ENTRY", `Line ${index + 1}: amounts cannot be negative`);
    }
    if (debit > 0n === credit > 0n) {
      throw new HttpError(
        400,
        "INVALID_ENTRY",
        `Line ${index + 1}: enter either a debit or a credit amount, not both or neither`,
      );
    }
    debits += debit;
    credits += credit;
  }

  if (debits !== credits) {
    throw new HttpError(400, "UNBALANCED_ENTRY", "Total debits must equal total credits", {
      debits: debits.toString(),
      credits: credits.toString(),
    });
  }
}

/** Save a balanced journal entry inside the caller's database transaction. */
export async function postJournal(
  tx: Tx,
  input: JournalInput,
): Promise<{ id: string; entryNo: number }> {
  if (input.description.trim() === "") {
    throw new HttpError(400, "INVALID_ENTRY", "A journal entry needs a description");
  }
  validateJournalLines(input.lines);

  const codes = [...new Set(input.lines.map((line) => line.account))];
  const accounts = await tx.ledgerAccount.findMany({ where: { code: { in: codes } } });
  const idByCode = new Map(accounts.map((account) => [account.code, account.id]));
  const unknown = codes.filter((code) => !idByCode.has(code));
  if (unknown.length > 0) {
    throw new HttpError(400, "UNKNOWN_ACCOUNT", `Unknown ledger account: ${unknown.join(", ")}`);
  }

  return tx.journalEntry.create({
    data: {
      date: input.date,
      description: input.description,
      source: input.source,
      createdById: input.createdById,
      lines: {
        create: input.lines.map((line) => ({
          accountId: idByCode.get(line.account) as string,
          debit: line.debit ?? 0n,
          credit: line.credit ?? 0n,
        })),
      },
    },
    select: { id: true, entryNo: true },
  });
}
