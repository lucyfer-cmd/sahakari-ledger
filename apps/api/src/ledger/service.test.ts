import { describe, expect, it } from "vitest";
import { listJournalSchema, manualJournalSchema } from "./service";

describe("manualJournalSchema", () => {
  it("parses a balanced manual entry shape with debit or credit lines", () => {
    const parsed = manualJournalSchema.parse({
      date: "2026-12-09",
      description: "  Office stationery purchase  ",
      lines: [
        { account: "5020", debit: "450.50" },
        { account: "1010", credit: "450.50" },
      ],
    });

    expect(parsed.description).toBe("Office stationery purchase");
    expect(parsed.lines).toEqual([
      { account: "5020", debit: 45050n, credit: undefined },
      { account: "1010", debit: undefined, credit: 45050n },
    ]);
  });

  it("rejects lines with both debit and credit or neither", () => {
    expect(
      manualJournalSchema.safeParse({
        date: "2026-12-09",
        description: "Bad line",
        lines: [
          { account: "1010", debit: "100", credit: "100" },
          { account: "2010", credit: "100" },
        ],
      }).success,
    ).toBe(false);

    expect(
      manualJournalSchema.safeParse({
        date: "2026-12-09",
        description: "Empty line",
        lines: [{ account: "1010" }, { account: "2010", credit: "100" }],
      }).success,
    ).toBe(false);
  });

  it("requires a description of at least 3 characters and between 2 and 30 lines", () => {
    expect(
      manualJournalSchema.safeParse({
        date: "2026-12-09",
        description: "ab",
        lines: [
          { account: "1010", debit: "100" },
          { account: "2010", credit: "100" },
        ],
      }).success,
    ).toBe(false);

    expect(
      manualJournalSchema.safeParse({
        date: "2026-12-09",
        description: "One line only",
        lines: [{ account: "1010", debit: "100" }],
      }).success,
    ).toBe(false);
  });
});

describe("listJournalSchema", () => {
  it("accepts optional date boundaries and source filter", () => {
    expect(
      listJournalSchema.parse({ from: "2026-12-01", to: "2026-12-22", source: "MANUAL" }),
    ).toEqual({
      page: 1,
      pageSize: 20,
      from: "2026-12-01",
      to: "2026-12-22",
      source: "MANUAL",
    });
  });
});
