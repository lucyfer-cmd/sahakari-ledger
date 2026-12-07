import { describe, expect, it } from "vitest";
import { isoDate, money, percent } from "./serialize";

describe("serialize", () => {
  it("sends money as an exact decimal string", () => {
    expect(money(0n)).toBe("0.00");
    expect(money(5n)).toBe("0.05");
    expect(money(123456n)).toBe("1234.56");
    expect(money(-250n)).toBe("-2.50");
    expect(money(123456789012345678n)).toBe("1234567890123456.78");
  });

  it("sends dates as YYYY-MM-DD", () => {
    expect(isoDate(new Date(Date.UTC(2026, 11, 9)))).toBe("2026-12-09");
    expect(isoDate(new Date(Date.UTC(2027, 0, 1)))).toBe("2027-01-01");
  });

  it("sends basis points as a percentage with two decimals", () => {
    expect(percent(0)).toBe("0.00");
    expect(percent(725)).toBe("7.25");
    expect(percent(1200)).toBe("12.00");
    expect(percent(10_000)).toBe("100.00");
  });
});
