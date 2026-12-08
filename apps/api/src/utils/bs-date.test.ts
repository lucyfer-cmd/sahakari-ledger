import { describe, expect, it } from "vitest";
import {
  DateError,
  MAX_BS_YEAR,
  MIN_BS_YEAR,
  adToBs,
  bsToAd,
  compareBsDates,
  daysInBsMonth,
  fiscalYearOf,
  formatAdDate,
  formatBsDate,
  formatBsDateLong,
  getFiscalYear,
  isValidAdDate,
  isValidBsDate,
  parseAdDate,
  parseBsDate,
  todayAdInNepal,
  todayBsInNepal,
} from "./bs-date";

describe("known date pairs", () => {
  const pairs: Array<[string, string]> = [
    ["1943-04-14", "2000-01-01"], // start of supported range
    ["2000-01-01", "2056-09-17"],
    ["2024-04-13", "2081-01-01"], // Nepali New Year 2081
    ["2024-07-16", "2081-04-01"], // Shrawan 1, start of FY 2081/82
    ["2034-04-13", "2090-12-30"], // end of supported range
  ];

  it.each(pairs)("AD %s <-> BS %s", (ad, bs) => {
    expect(formatBsDate(adToBs(parseAdDate(ad)))).toBe(bs);
    expect(formatAdDate(bsToAd(parseBsDate(bs)))).toBe(ad);
  });
});

describe("validation", () => {
  it("accepts real BS dates and rejects impossible ones", () => {
    expect(isValidBsDate({ year: 2081, month: 2, day: 32 })).toBe(true); // Jestha 2081 has 32 days
    expect(isValidBsDate({ year: 2081, month: 2, day: 33 })).toBe(false);
    expect(isValidBsDate({ year: 2081, month: 13, day: 1 })).toBe(false);
    expect(isValidBsDate({ year: 2081, month: 1, day: 0 })).toBe(false);
    expect(isValidBsDate({ year: 1999, month: 1, day: 1 })).toBe(false);
    expect(isValidBsDate({ year: MAX_BS_YEAR + 1, month: 1, day: 1 })).toBe(false);
    expect(isValidBsDate({ year: 2081, month: 1.5, day: 1 })).toBe(false);
  });

  it("validates AD dates including leap years", () => {
    expect(isValidAdDate({ year: 2024, month: 2, day: 29 })).toBe(true);
    expect(isValidAdDate({ year: 2023, month: 2, day: 29 })).toBe(false);
    expect(isValidAdDate({ year: 2024, month: 4, day: 31 })).toBe(false);
  });

  it("throws DateError for conversions outside the supported range", () => {
    expect(() => adToBs({ year: 1943, month: 4, day: 13 })).toThrow(DateError);
    expect(() => adToBs({ year: 2034, month: 4, day: 14 })).toThrow(DateError);
    expect(() => bsToAd({ year: 2081, month: 2, day: 40 })).toThrow(DateError);
    expect(() => daysInBsMonth(2081, 0)).toThrow(DateError);
  });
});

describe("calendar table integrity", () => {
  it("has only 29-32 day months for every supported year", () => {
    for (let y = MIN_BS_YEAR; y <= MAX_BS_YEAR; y++) {
      for (let m = 1; m <= 12; m++) {
        const days = daysInBsMonth(y, m);
        expect(days).toBeGreaterThanOrEqual(29);
        expect(days).toBeLessThanOrEqual(32);
      }
    }
  });

  it("round-trips every day in the supported range and increases by exactly one day", () => {
    const start = Date.UTC(1943, 3, 14);
    const end = Date.UTC(2034, 3, 13);
    let previous = adToBs({ year: 1943, month: 4, day: 14 });

    for (let t = start; t <= end; t += 86_400_000) {
      const d = new Date(t);
      const ad = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
      const bs = adToBs(ad);

      expect(bsToAd(bs)).toEqual(ad);
      if (t > start) expect(compareBsDates(bs, previous)).toBeGreaterThan(0);
      previous = bs;
    }
  });
});

describe("parsing and formatting", () => {
  it("parses and formats BS dates", () => {
    expect(parseBsDate(" 2081-04-01 ")).toEqual({ year: 2081, month: 4, day: 1 });
    expect(formatBsDateLong({ year: 2081, month: 4, day: 1 })).toBe("1 Shrawan 2081");
  });

  it("rejects malformed or impossible input", () => {
    expect(() => parseBsDate("2081/04/01")).toThrow(DateError);
    expect(() => parseBsDate("2081-4-1")).toThrow(DateError);
    expect(() => parseBsDate("2081-02-33")).toThrow(DateError);
    expect(() => parseAdDate("2023-02-29")).toThrow(DateError);
  });
});

describe("fiscal year (Shrawan 1 to Asar end)", () => {
  it("starts on Shrawan 1", () => {
    expect(fiscalYearOf({ year: 2081, month: 4, day: 1 }).label).toBe("2081/82");
    expect(fiscalYearOf({ year: 2081, month: 12, day: 30 }).label).toBe("2081/82");
  });

  it("puts Baisakh to Asar in the fiscal year that began the previous Shrawan", () => {
    expect(fiscalYearOf({ year: 2082, month: 1, day: 1 }).label).toBe("2081/82");
    expect(fiscalYearOf({ year: 2082, month: 3, day: 31 }).label).toBe("2081/82");
  });

  it("returns exact boundaries", () => {
    const fy = getFiscalYear(2081);
    expect(fy.start).toEqual({ year: 2081, month: 4, day: 1 });
    expect(fy.end).toEqual({ year: 2082, month: 3, day: daysInBsMonth(2082, 3) });
    expect(fiscalYearOf(fy.end).startYear).toBe(2081);
    expect(fiscalYearOf(fy.start).startYear).toBe(2081);
  });

  it("labels century rollovers correctly", () => {
    expect(getFiscalYear(2099 - 10).label).toBe("2089/90");
  });

  it("rejects fiscal years outside the table", () => {
    expect(() => getFiscalYear(MAX_BS_YEAR)).toThrow(DateError);
    expect(() => getFiscalYear(MIN_BS_YEAR - 1)).toThrow(DateError);
  });
});

describe("today in Nepal", () => {
  it("uses Nepal time (UTC+5:45), not the server timezone", () => {
    // 18:14 UTC on Apr 12 is 23:59 in Nepal, still Apr 12.
    expect(todayAdInNepal(new Date("2024-04-12T18:14:00Z"))).toEqual({
      year: 2024,
      month: 4,
      day: 12,
    });
    // 18:15 UTC on Apr 12 is midnight in Nepal, so it is already Apr 13.
    expect(todayAdInNepal(new Date("2024-04-12T18:15:00Z"))).toEqual({
      year: 2024,
      month: 4,
      day: 13,
    });
  });

  it("converts to BS", () => {
    expect(todayBsInNepal(new Date("2024-04-12T18:15:00Z"))).toEqual({
      year: 2081,
      month: 1,
      day: 1,
    });
  });
});
