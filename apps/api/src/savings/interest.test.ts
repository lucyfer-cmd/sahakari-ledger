import { describe, expect, it } from "vitest";
import { isoToDbDate } from "../lib/dates";
import { calculateInterest, calculateTds } from "./interest";

const d = isoToDbDate;
const rupees = (n: number) => BigInt(n) * 100n;

describe("calculateInterest", () => {
  it("charges a steady balance for every day of the period", () => {
    // Rs 100,000 held for 30 days at 6%: 100000 * 0.06 * 30 / 365 = 493.15
    const interest = calculateInterest({
      changes: [{ date: d("2026-11-01"), delta: rupees(100_000) }],
      from: d("2026-12-01"),
      to: d("2026-12-30"),
      rateBp: 600,
    });
    expect(interest).toBe(49_315n);
  });

  it("counts a deposit from the day it is made", () => {
    // Deposit on 11 Dec; days 11..30 inclusive = 20 days.
    const interest = calculateInterest({
      changes: [{ date: d("2026-12-11"), delta: rupees(100_000) }],
      from: d("2026-12-01"),
      to: d("2026-12-30"),
      rateBp: 600,
    });
    expect(interest).toBe(32_877n); // 100000 * 0.06 * 20 / 365 = 328.77
  });

  it("stops counting money from the day it is withdrawn", () => {
    const interest = calculateInterest({
      changes: [
        { date: d("2026-11-01"), delta: rupees(100_000) },
        { date: d("2026-12-16"), delta: rupees(-100_000) },
      ],
      from: d("2026-12-01"),
      to: d("2026-12-30"),
      rateBp: 600,
    });
    expect(interest).toBe(24_658n); // 15 days: 100000 * 0.06 * 15 / 365 = 246.58
  });

  it("handles several changes in any order", () => {
    const changes = [
      { date: d("2026-12-20"), delta: rupees(50_000) },
      { date: d("2026-12-05"), delta: rupees(20_000) },
      { date: d("2026-11-15"), delta: rupees(10_000) },
    ];
    const shuffled = calculateInterest({
      changes,
      from: d("2026-12-01"),
      to: d("2026-12-31"),
      rateBp: 800,
    });
    const sorted = calculateInterest({
      changes: [...changes].sort((a, b) => a.date.getTime() - b.date.getTime()),
      from: d("2026-12-01"),
      to: d("2026-12-31"),
      rateBp: 800,
    });
    expect(shuffled).toBe(sorted);
    // 10k for 4 days, 30k for 15 days, 80k for 12 days = 40k+450k+960k = 1,450k rupee-days
    // 1,450,000 * 0.08 / 365 = 317.81
    expect(shuffled).toBe(31_781n);
  });

  it("ignores changes after the period ends", () => {
    const interest = calculateInterest({
      changes: [
        { date: d("2026-11-01"), delta: rupees(1_000) },
        { date: d("2027-01-15"), delta: rupees(999_999) },
      ],
      from: d("2026-12-01"),
      to: d("2026-12-31"),
      rateBp: 600,
    });
    expect(interest).toBe(
      calculateInterest({
        changes: [{ date: d("2026-11-01"), delta: rupees(1_000) }],
        from: d("2026-12-01"),
        to: d("2026-12-31"),
        rateBp: 600,
      }),
    );
  });

  it("is zero for an empty account, a zero rate, or no money", () => {
    const base = { from: d("2026-12-01"), to: d("2026-12-31") };
    expect(calculateInterest({ ...base, changes: [], rateBp: 600 })).toBe(0n);
    expect(
      calculateInterest({
        ...base,
        changes: [{ date: d("2026-01-01"), delta: 500_000n }],
        rateBp: 0,
      }),
    ).toBe(0n);
  });

  it("works for a one-day period", () => {
    const interest = calculateInterest({
      changes: [{ date: d("2026-11-01"), delta: rupees(36_500) }],
      from: d("2026-12-01"),
      to: d("2026-12-01"),
      rateBp: 1000,
    });
    expect(interest).toBe(1_000n); // 36,500 * 10% / 365 = Rs 10.00
  });

  it("rejects a period that ends before it starts", () => {
    expect(() =>
      calculateInterest({ changes: [], from: d("2026-12-31"), to: d("2026-12-01"), rateBp: 600 }),
    ).toThrow(RangeError);
  });
});

describe("calculateTds", () => {
  it("takes the configured share, rounded to the paisa", () => {
    expect(calculateTds(49_315n, 500)).toBe(2_466n); // 5% of 493.15 = 24.6575 -> 24.66
    expect(calculateTds(10_000n, 500)).toBe(500n);
    expect(calculateTds(0n, 500)).toBe(0n);
    expect(calculateTds(12_345n, 0)).toBe(0n);
  });
});
