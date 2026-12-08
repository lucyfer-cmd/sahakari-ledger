import { describe, expect, it } from "vitest";
import {
  MoneyError,
  amountInWords,
  formatNpr,
  groupLakhCrore,
  paisaToDecimalString,
  parseNpr,
} from "./money";

describe("groupLakhCrore", () => {
  it.each([
    ["0", "0"],
    ["999", "999"],
    ["1000", "1,000"],
    ["12345", "12,345"],
    ["100000", "1,00,000"],
    ["1234567", "12,34,567"],
    ["10000000", "1,00,00,000"],
    ["123456789", "12,34,56,789"],
    ["1234567890123", "12,34,56,78,90,123"],
  ])("%s -> %s", (input, expected) => {
    expect(groupLakhCrore(input)).toBe(expected);
  });
});

describe("formatNpr", () => {
  it("formats in English with lakh/crore grouping", () => {
    expect(formatNpr(0n)).toBe("Rs. 0.00");
    expect(formatNpr(5n)).toBe("Rs. 0.05");
    expect(formatNpr(123456789n)).toBe("Rs. 12,34,567.89");
    expect(formatNpr(1_000_000_000n)).toBe("Rs. 1,00,00,000.00");
  });

  it("formats in Nepali with Nepali numerals", () => {
    expect(formatNpr(123456789n, { locale: "ne" })).toBe("रू १२,३४,५६७.८९");
  });

  it("can drop the symbol and the .00", () => {
    expect(formatNpr(150000n, { symbol: false })).toBe("1,500.00");
    expect(formatNpr(150000n, { decimals: "auto" })).toBe("Rs. 1,500");
    expect(formatNpr(150050n, { decimals: "auto" })).toBe("Rs. 1,500.50");
  });

  it("handles negative amounts", () => {
    expect(formatNpr(-123456n)).toBe("-Rs. 1,234.56");
    expect(formatNpr(-123456n, { negative: "parentheses" })).toBe("(Rs. 1,234.56)");
    expect(formatNpr(-5n)).toBe("-Rs. 0.05");
  });
});

describe("paisaToDecimalString", () => {
  it("produces exact decimal strings", () => {
    expect(paisaToDecimalString(0n)).toBe("0.00");
    expect(paisaToDecimalString(7n)).toBe("0.07");
    expect(paisaToDecimalString(123456n)).toBe("1234.56");
    expect(paisaToDecimalString(-123456n)).toBe("-1234.56");
  });
});

describe("parseNpr", () => {
  it.each([
    ["1234.56", 123456n],
    ["1234", 123400n],
    ["1234.5", 123450n],
    ["Rs. 12,34,567.89", 123456789n],
    ["Rs.500", 50000n],
    ["NPR 500", 50000n],
    ["रू १२,३४,५६७.८९", 123456789n],
    ["१२३४", 123400n],
    ["-500", -50000n],
    ["-Rs. 500.25", -50025n],
    ["Rs. -500.25", -50025n],
    ["(500.50)", -50050n],
    ["  0.05  ", 5n],
    ["0", 0n],
  ])("parses %s", (input, expected) => {
    expect(parseNpr(input)).toBe(expected);
  });

  it.each([
    "",
    "abc",
    "12.345",
    "12.",
    ".5",
    "1 2",
    "Rs.",
    "--5",
    "(-5)",
    "-(5)",
    "- -5",
    "12,34.5.6",
    "1e5",
  ])("rejects %j", (input) => {
    expect(() => parseNpr(input)).toThrow(MoneyError);
  });
});

describe("format and parse round trip", () => {
  it("returns the original amount for 5,000 pseudo-random values", () => {
    let seed = 12345n;
    const next = () => {
      seed = (seed * 6364136223846793005n + 1442695040888963407n) % 2n ** 64n;
      return seed;
    };

    for (let i = 0; i < 5000; i++) {
      const digits = Number(next() % 15n) + 1; // 1 to 15 digits
      const paisa = (next() % 10n ** BigInt(digits)) * (next() % 2n === 0n ? 1n : -1n);

      expect(parseNpr(formatNpr(paisa))).toBe(paisa);
      expect(parseNpr(formatNpr(paisa, { locale: "ne" }))).toBe(paisa);
      expect(parseNpr(formatNpr(paisa, { negative: "parentheses" }))).toBe(paisa);
      expect(parseNpr(paisaToDecimalString(paisa))).toBe(paisa);
    }
  });
});

describe("amountInWords", () => {
  it("writes lakh and crore amounts", () => {
    expect(amountInWords(12345678n)).toBe(
      "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Paisa Seventy Eight Only",
    );
    expect(amountInWords(1_000_000_000n)).toBe("Rupees One Crore Only");
    expect(amountInWords(250_000_00n)).toBe("Rupees Two Lakh Fifty Thousand Only");
  });

  it("handles small and edge amounts", () => {
    expect(amountInWords(0n)).toBe("Rupees Zero Only");
    expect(amountInWords(100n)).toBe("Rupees One Only");
    expect(amountInWords(5n)).toBe("Paisa Five Only");
    expect(amountInWords(1050n)).toBe("Rupees Ten and Paisa Fifty Only");
    expect(amountInWords(1_00_000_00n)).toBe("Rupees One Lakh Only");
    expect(amountInWords(11_00n)).toBe("Rupees Eleven Only");
    expect(amountInWords(1_000_00n)).toBe("Rupees One Thousand Only");
    expect(amountInWords(1_001_00n)).toBe("Rupees One Thousand One Only");
  });

  it("writes amounts above 99 crore by counting crores", () => {
    expect(amountInWords(150_00_00_000_00n)).toBe("Rupees One Hundred Fifty Crore Only");
  });

  it("rejects negative and absurdly large amounts", () => {
    expect(() => amountInWords(-1n)).toThrow(MoneyError);
    expect(() => amountInWords(10n ** 17n)).toThrow(MoneyError);
  });
});
