import { describe, expect, it } from "vitest";
import { adToBs } from "../utils/bs-date";
import { dbDateToAd, isoToDbDate } from "../lib/dates";
import { buildSchedule, scheduleTotals, type LoanMethodName } from "./schedule";

const rupees = (n: number) => BigInt(n) * 100n;
const disbursedOn = isoToDbDate("2026-12-09"); // BS 2083-08-23

describe("declining balance (equal monthly payments)", () => {
  const schedule = buildSchedule({
    principal: rupees(100_000),
    rateBp: 1200,
    termMonths: 12,
    method: "DECLINING",
    disbursedOn,
  });

  it("matches the standard EMI figure of Rs 8,884.88", () => {
    for (const item of schedule.slice(0, 11)) {
      expect(item.principalDue + item.interestDue).toBe(888_488n);
    }
  });

  it("charges the first month's interest on the whole principal", () => {
    expect(schedule[0]?.interestDue).toBe(100_000n); // 1% of 100,000 = Rs 1,000.00
    expect(schedule[0]?.principalDue).toBe(788_488n);
  });

  it("repays the principal exactly, with interest falling each month", () => {
    expect(scheduleTotals(schedule).principal).toBe(rupees(100_000));
    for (let i = 1; i < schedule.length; i++) {
      expect((schedule[i] as { interestDue: bigint }).interestDue).toBeLessThan(
        (schedule[i - 1] as { interestDue: bigint }).interestDue,
      );
    }
    // Total interest for this loan is Rs 6,618.55 under the standard formula.
    expect(scheduleTotals(schedule).interest).toBeGreaterThan(661_800n);
    expect(scheduleTotals(schedule).interest).toBeLessThan(662_000n);
  });

  it("lets the last installment absorb rounding, within a few paisa of the others", () => {
    const last = schedule[11] as { principalDue: bigint; interestDue: bigint };
    expect(Math.abs(Number(last.principalDue + last.interestDue - 888_488n))).toBeLessThanOrEqual(
      12,
    );
  });

  it("handles a zero rate as equal principal payments", () => {
    const free = buildSchedule({
      principal: rupees(1_200),
      rateBp: 0,
      termMonths: 12,
      method: "DECLINING",
      disbursedOn,
    });
    expect(free.every((item) => item.interestDue === 0n)).toBe(true);
    expect(free.every((item) => item.principalDue === rupees(100))).toBe(true);
  });
});

describe("flat rate", () => {
  const schedule = buildSchedule({
    principal: rupees(100_000),
    rateBp: 1200,
    termMonths: 12,
    method: "FLAT",
    disbursedOn,
  });

  it("charges interest on the original principal for the whole term", () => {
    // 100,000 x 12% x 1 year = Rs 12,000
    expect(scheduleTotals(schedule).interest).toBe(rupees(12_000));
    expect(schedule.every((item) => item.interestDue === rupees(1_000))).toBe(true);
  });

  it("splits principal evenly and puts the remainder in the last installment", () => {
    expect(schedule[0]?.principalDue).toBe(833_333n);
    expect(schedule[11]?.principalDue).toBe(833_337n);
    expect(scheduleTotals(schedule).principal).toBe(rupees(100_000));
  });
});

describe("due dates", () => {
  it("fall on the same day of each following Bikram Sambat month", () => {
    const schedule = buildSchedule({
      principal: rupees(10_000),
      rateBp: 1000,
      termMonths: 6,
      method: "FLAT",
      disbursedOn,
    });
    const due = schedule.map((item) => adToBs(dbDateToAd(item.dueDate)));
    expect(due[0]).toEqual({ year: 2083, month: 9, day: 23 });
    expect(due[1]).toEqual({ year: 2083, month: 10, day: 23 });
    expect(due[3]).toEqual({ year: 2083, month: 12, day: 23 });
    expect(due[4]).toEqual({ year: 2084, month: 1, day: 23 });
    expect(due.map((d) => d.day)).toEqual([23, 23, 23, 23, 23, 23]);
  });
});

describe("any loan", () => {
  it("always repays the exact principal, in order, with non-negative amounts", () => {
    let seed = 987654321;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 400; i++) {
      const method: LoanMethodName = random() < 0.5 ? "FLAT" : "DECLINING";
      const principal = BigInt(Math.floor(random() * 5_000_000_00) + 100_00); // Rs 100 to Rs 5,000,000
      const termMonths = Math.floor(random() * 60) + 1;
      const rateBp = Math.floor(random() * 3500);
      const schedule = buildSchedule({ principal, rateBp, termMonths, method, disbursedOn });

      expect(schedule).toHaveLength(termMonths);
      expect(scheduleTotals(schedule).principal).toBe(principal);
      for (const [index, item] of schedule.entries()) {
        expect(item.number).toBe(index + 1);
        expect(item.principalDue).toBeGreaterThanOrEqual(0n);
        expect(item.interestDue).toBeGreaterThanOrEqual(0n);
        if (index > 0) {
          expect(item.dueDate.getTime()).toBeGreaterThan(
            (schedule[index - 1] as { dueDate: Date }).dueDate.getTime(),
          );
        }
      }
    }
  });

  it("fails clearly when the schedule would run past the calendar table (BS 2090)", () => {
    expect(() =>
      buildSchedule({
        principal: rupees(1000),
        rateBp: 1000,
        termMonths: 120,
        method: "FLAT",
        disbursedOn,
      }),
    ).toThrow(/outside the supported range/);
  });

  it("rejects impossible loans", () => {
    const base = {
      principal: rupees(1000),
      rateBp: 1000,
      termMonths: 6,
      method: "FLAT" as const,
      disbursedOn,
    };
    expect(() => buildSchedule({ ...base, principal: 0n })).toThrow(RangeError);
    expect(() => buildSchedule({ ...base, termMonths: 0 })).toThrow(RangeError);
    expect(() => buildSchedule({ ...base, rateBp: -1 })).toThrow(RangeError);
  });
});
