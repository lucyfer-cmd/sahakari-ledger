import { describe, expect, it } from "vitest";
import { formatAmount, formatDate, formatInteger, formatNo, formatPercent } from "./format";

describe("formatting for display", () => {
  it("writes amounts in lakh/crore style, in both languages", () => {
    expect(formatAmount("1234567.80", "en")).toBe("Rs. 12,34,567.80");
    expect(formatAmount("1234567.80", "ne")).toBe("रू १२,३४,५६७.८०");
    expect(formatAmount("0.05", "en", { symbol: false })).toBe("0.05");
    expect(formatAmount("-250.00", "en")).toBe("-Rs. 250.00");
  });

  it("writes numbers like M-0007", () => {
    expect(formatNo("M", 7, "en")).toBe("M-0007");
    expect(formatNo("L", 12, "ne")).toBe("L-००१२");
  });

  it("shows Bikram Sambat dates for Gregorian input", () => {
    expect(formatDate("2026-12-09", "en")).toBe("2083-08-23");
    expect(formatDate("2026-12-09", "ne")).toBe("२०८३-०८-२३");
    expect(formatDate("2026-12-09", "en", "long")).toBe("23 Mangsir 2083");
    expect(formatDate("2026-12-09", "ne", "long")).toBe("२३ मंसिर २०८३");
  });

  it("falls back to the original text for dates outside the calendar", () => {
    expect(formatDate("1900-01-01", "en")).toBe("1900-01-01");
  });

  it("formats percentages and integers", () => {
    expect(formatPercent("12.50", "en")).toBe("12.5%");
    expect(formatPercent("7.00", "ne")).toBe("७%");
    expect(formatInteger(30, "ne")).toBe("३०");
  });
});
