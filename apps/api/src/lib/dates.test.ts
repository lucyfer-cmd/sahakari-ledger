import { describe, expect, it } from "vitest";
import { adToBs, daysInBsMonth, MAX_BS_YEAR, MIN_BS_YEAR } from "../utils/bs-date";
import {
  addBsMonths,
  addBsMonthsToDbDate,
  addDaysToIso,
  adToDbDate,
  daysBetween,
  dbDateToAd,
  dbDateToIso,
  isoDaysAgo,
  isoToDbDate,
  todayDbDate,
  todayIso,
} from "./dates";

describe("database dates", () => {
  it("round-trips through UTC midnight", () => {
    const date = isoToDbDate("2026-12-09");
    expect(date.toISOString()).toBe("2026-12-09T00:00:00.000Z");
    expect(dbDateToIso(date)).toBe("2026-12-09");
    expect(dbDateToAd(adToDbDate({ year: 2024, month: 2, day: 29 }))).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
  });

  it("counts whole days, including across daylight-saving style gaps", () => {
    expect(daysBetween(isoToDbDate("2026-12-01"), isoToDbDate("2026-12-31"))).toBe(30);
    expect(daysBetween(isoToDbDate("2026-12-31"), isoToDbDate("2026-12-01"))).toBe(-30);
    expect(daysBetween(isoToDbDate("2026-03-01"), isoToDbDate("2026-04-01"))).toBe(31);
  });

  it("knows today's date in Nepal, not in the server's timezone", () => {
    expect(todayIso(new Date("2024-04-12T18:14:00Z"))).toBe("2024-04-12");
    expect(todayIso(new Date("2024-04-12T18:15:00Z"))).toBe("2024-04-13");
  });
});

describe("adding BS months", () => {
  it("keeps the day and rolls the year over", () => {
    expect(addBsMonths({ year: 2083, month: 8, day: 23 }, 1)).toEqual({
      year: 2083,
      month: 9,
      day: 23,
    });
    expect(addBsMonths({ year: 2083, month: 11, day: 10 }, 2)).toEqual({
      year: 2084,
      month: 1,
      day: 10,
    });
    expect(addBsMonths({ year: 2083, month: 1, day: 10 }, 24)).toEqual({
      year: 2085,
      month: 1,
      day: 10,
    });
    expect(addBsMonths({ year: 2083, month: 1, day: 10 }, 0)).toEqual({
      year: 2083,
      month: 1,
      day: 10,
    });
  });

  it("clamps to the length of a shorter month", () => {
    let checked = 0;
    for (let year = MIN_BS_YEAR; year < MAX_BS_YEAR; year++) {
      for (let month = 1; month <= 11; month++) {
        const long = daysInBsMonth(year, month);
        const next = daysInBsMonth(year, month + 1);
        if (long > next) {
          const result = addBsMonths({ year, month, day: long }, 1);
          expect(result).toEqual({ year, month: month + 1, day: next });
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it("works on database dates", () => {
    const due = addBsMonthsToDbDate(isoToDbDate("2026-12-09"), 1);
    expect(adToBs(dbDateToAd(due))).toEqual({ year: 2083, month: 9, day: 23 });
  });
});

describe("ISO day offsets", () => {
  it("adds and subtracts days from YYYY-MM-DD dates and computes relative Nepal dates", () => {
    expect(addDaysToIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToIso("2027-01-01", -1)).toBe("2026-12-31");

    const now = new Date("2024-04-12T18:15:00Z"); // 2024-04-13 in Nepal
    expect(dbDateToIso(todayDbDate(now))).toBe("2024-04-13");
    expect(isoDaysAgo(3, now)).toBe("2024-04-10");
  });
});
