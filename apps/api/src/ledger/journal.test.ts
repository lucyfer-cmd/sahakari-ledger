import { describe, expect, it } from "vitest";
import type { HttpError } from "../errors";
import { validateJournalLines } from "./journal";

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
