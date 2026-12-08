import { describe, expect, it } from "vitest";
import { formatBsDateLongNe } from "./bs-date";
import { fromNepaliDigits, toNepaliDigits } from "./nepali-numerals";

describe("Nepali numerals", () => {
  it("converts ASCII digits to Nepali digits", () => {
    expect(toNepaliDigits("0123456789")).toBe("०१२३४५६७८९");
    expect(toNepaliDigits(2081)).toBe("२०८१");
    expect(toNepaliDigits("1,23,456.78")).toBe("१,२३,४५६.७८");
  });

  it("converts Nepali digits back to ASCII digits", () => {
    expect(fromNepaliDigits("०१२३४५६७८९")).toBe("0123456789");
    expect(fromNepaliDigits("रू १२,३४५.६०")).toBe("रू 12,345.60");
  });

  it("leaves other characters alone", () => {
    expect(toNepaliDigits("Rs. abc")).toBe("Rs. abc");
    expect(fromNepaliDigits("abc")).toBe("abc");
  });
});

describe("formatBsDateLongNe", () => {
  it("writes the date in Nepali", () => {
    expect(formatBsDateLongNe({ year: 2081, month: 4, day: 1 })).toBe("१ श्रावण २०८१");
    expect(formatBsDateLongNe({ year: 2081, month: 1, day: 15 })).toBe("१५ बैशाख २०८१");
  });
});
