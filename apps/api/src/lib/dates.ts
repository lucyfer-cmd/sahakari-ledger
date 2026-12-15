import {
  adToBs,
  bsToAd,
  daysInBsMonth,
  formatAdDate,
  parseAdDate,
  todayAdInNepal,
  type AdDate,
  type BsDate,
} from "../utils/bs-date";

/**
 * Calendar dates are stored in PostgreSQL DATE columns and handled in code as
 * JavaScript Dates at UTC midnight, so the server's timezone never shifts a day.
 */

const MS_PER_DAY = 86_400_000;

export function adToDbDate(ad: AdDate): Date {
  return new Date(Date.UTC(ad.year, ad.month - 1, ad.day));
}

export function dbDateToAd(date: Date): AdDate {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** "2026-12-09" -> Date at UTC midnight. Throws DateError for impossible dates. */
export function isoToDbDate(iso: string): Date {
  return adToDbDate(parseAdDate(iso));
}

export function dbDateToIso(date: Date): string {
  return formatAdDate(dbDateToAd(date));
}

/** Today's date in Nepal. */
export function todayDbDate(now: Date = new Date()): Date {
  return adToDbDate(todayAdInNepal(now));
}

export function todayIso(now: Date = new Date()): string {
  return formatAdDate(todayAdInNepal(now));
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** Add months in the Bikram Sambat calendar, keeping the day (clamped to the month's length). */
export function addBsMonths(bs: BsDate, months: number): BsDate {
  const total = bs.year * 12 + (bs.month - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return { year, month, day: Math.min(bs.day, daysInBsMonth(year, month)) };
}

export function addBsMonthsToDbDate(date: Date, months: number): Date {
  return adToDbDate(bsToAd(addBsMonths(adToBs(dbDateToAd(date)), months)));
}

/** Add (or subtract) whole days to a "YYYY-MM-DD" date. */
export function addDaysToIso(iso: string, days: number): string {
  return dbDateToIso(new Date(isoToDbDate(iso).getTime() + days * MS_PER_DAY));
}

/** The date `days` before today (in Nepal) as "YYYY-MM-DD". */
export function isoDaysAgo(days: number, now: Date = new Date()): string {
  return addDaysToIso(todayIso(now), -days);
}
