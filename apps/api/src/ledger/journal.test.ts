import { describe, expect, it, vi } from "vitest";
import type { HttpError } from "../errors";
import { postJournal, validateJournalLines, type Tx } from "./journal";

function errorOf(fn: () => void): HttpError {
  try {
    fn();
  } catch (error) {
    return error as HttpError;
  }
  throw new Error("expected an error");
}

describe("validateJournalLines", () => {
  it("accepts a balanced entry", () => {
    expect(() =>
      validateJournalLines([
        { account: "1010", debit: 1000n },
        { account: "2010", credit: 1000n },
      ]),
    ).not.toThrow();
  });

  it("accepts entries with several lines on one side", () => {
    expect(() =>
      validateJournalLines([
        { account: "5010", debit: 1000n },
        { account: "2010", credit: 900n },
        { account: "2030", credit: 100n },
      ]),
    ).not.toThrow();
  });

  it("rejects fewer than two lines", () => {
    expect(errorOf(() => validateJournalLines([{ account: "1010", debit: 5n }])).code).toBe(
      "INVALID_ENTRY",
    );
    expect(errorOf(() => validateJournalLines([])).code).toBe("INVALID_ENTRY");
  });

  it("rejects totals that do not match, reporting both", () => {
    const error = errorOf(() =>
      validateJournalLines([
        { account: "1010", debit: 1000n },
        { account: "2010", credit: 999n },
      ]),
    );
    expect(error.code).toBe("UNBALANCED_ENTRY");
    expect(error.details).toEqual({ debits: "1000", credits: "999" });
  });

  it("rejects lines with both or neither of debit and credit", () => {
    const both = errorOf(() =>
      validateJournalLines([
        { account: "1010", debit: 5n, credit: 5n },
        { account: "2010", credit: 5n },
      ]),
    );
    const neither = errorOf(() =>
      validateJournalLines([{ account: "1010" }, { account: "2010", credit: 5n }]),
    );
    expect(both.code).toBe("INVALID_ENTRY");
    expect(neither.code).toBe("INVALID_ENTRY");
  });

  it("rejects negative amounts", () => {
    const error = errorOf(() =>
      validateJournalLines([
        { account: "1010", debit: -5n },
        { account: "2010", credit: -5n },
      ]),
    );
    expect(error.code).toBe("INVALID_ENTRY");
  });
});

describe("postJournal", () => {
  const date = new Date(Date.UTC(2026, 11, 17));

  function makeTx(accounts: { id: string; code: string }[]) {
    const findMany = vi.fn().mockResolvedValue(accounts);
    const create = vi.fn().mockResolvedValue({ id: "entry-1", entryNo: 42 });
    const tx = {
      ledgerAccount: { findMany },
      journalEntry: { create },
    } as unknown as Tx;
    return { tx, findMany, create };
  }

  it("rejects blank descriptions before touching the database", async () => {
    const { tx, findMany } = makeTx([]);

    await expect(
      postJournal(tx, {
        date,
        description: "   ",
        source: "MANUAL",
        createdById: "user-1",
        lines: [
          { account: "1010", debit: 100n },
          { account: "2010", credit: 100n },
        ],
      }),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_ENTRY" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects unknown ledger account codes", async () => {
    const { tx, create } = makeTx([{ id: "acc-cash", code: "1010" }]);

    await expect(
      postJournal(tx, {
        date,
        description: "Opening adjustment",
        source: "MANUAL",
        createdById: "user-1",
        lines: [
          { account: "1010", debit: 500n },
          { account: "9999", credit: 500n },
        ],
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "UNKNOWN_ACCOUNT",
      message: "Unknown ledger account: 9999",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("maps account codes to ids and creates the entry with 0n defaults", async () => {
    const { tx, create } = makeTx([
      { id: "acc-cash", code: "1010" },
      { id: "acc-savings", code: "2010" },
    ]);

    const result = await postJournal(tx, {
      date,
      description: "Cash deposit",
      source: "SAVINGS",
      createdById: "user-1",
      lines: [
        { account: "1010", debit: 2500n },
        { account: "2010", credit: 2500n },
      ],
    });

    expect(result).toEqual({ id: "entry-1", entryNo: 42 });
    expect(create).toHaveBeenCalledWith({
      data: {
        date,
        description: "Cash deposit",
        source: "SAVINGS",
        createdById: "user-1",
        lines: {
          create: [
            { accountId: "acc-cash", debit: 2500n, credit: 0n },
            { accountId: "acc-savings", debit: 0n, credit: 2500n },
          ],
        },
      },
      select: { id: true, entryNo: true },
    });
  });
});
