import { dateConfigMap } from "nepali-date-converter";
import { toNepaliDigits } from "./nepali-numerals";

/**
 * Bikram Sambat (BS) <-> Gregorian (AD) date utilities.
 *
 * Design rules:
 * - Dates are plain { year, month, day } values with 1-based months.
 *   No JavaScript Date objects cross the public API, so the server's
 *   timezone can never shift a date by one day.
 * - Month lengths come from the community calendar table shipped with
 *   `nepali-date-converter` (BS 2000-2090). Conversion itself is our own code.
 * - Store AD dates in the database and convert to BS for display.
 */

export interface BsDate {
  year: number;
  /** 1 = Baisakh ... 4 = Shrawan ... 12 = Chaitra */
  month: number;
  day: number;
}

export interface AdDate {
  year: number;
  /** 1 = January ... 12 = December */
  month: number;
  day: number;
}

export class DateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DateError";
  }
}

export const BS_MONTHS_EN = [
  "Baisakh",
  "Jestha",
  "Asar",
  "Shrawan",
  "Bhadra",
  "Aswin",
  "Kartik",
  "Mangsir",
  "Poush",
  "Magh",
  "Falgun",
  "Chaitra",
] as const;

export const BS_MONTHS_NE = [
  "बैशाख",
  "जेष्ठ",
  "आषाढ",
  "श्रावण",
  "भाद्र",
  "आश्विन",
  "कार्तिक",
  "मंसिर",
  "पौष",
  "माघ",
  "फाल्गुण",
  "चैत्र",
] as const;

/** First month of the Nepali fiscal year (Shrawan). */
export const FISCAL_YEAR_START_MONTH = 4;

const MS_PER_DAY = 86_400_000;

// BS 2000-01-01 is AD 1943-04-14.
const EPOCH_BS_YEAR = 2000;
const EPOCH_AD_DAYS = Date.UTC(1943, 3, 14) / MS_PER_DAY;

// Month lengths per BS year, built once from the calendar table.
const yearTable = new Map<number, number[]>();
for (const [yearKey, months] of Object.entries(dateConfigMap)) {
  yearTable.set(Number(yearKey), [
    months.Baisakh,
    months.Jestha,
    months.Asar,
    months.Shrawan,
    months.Bhadra,
    months.Aswin,
    months.Kartik,
    months.Mangsir,
    months.Poush,
    months.Magh,
    months.Falgun,
    months.Chaitra,
  ]);
}

export const MIN_BS_YEAR = EPOCH_BS_YEAR;
export const MAX_BS_YEAR = Math.max(...yearTable.keys());

// Days from the epoch to Baisakh 1 of each BS year (prefix sums).
const yearStartOffset = new Map<number, number>();
{
  let running = 0;
  for (let y = MIN_BS_YEAR; y <= MAX_BS_YEAR; y++) {
    yearStartOffset.set(y, running);
    running += monthLengths(y).reduce((a, b) => a + b, 0);
  }
  yearStartOffset.set(MAX_BS_YEAR + 1, running);
}
const TOTAL_DAYS = yearStartOffset.get(MAX_BS_YEAR + 1) as number;

function monthLengths(year: number): number[] {
  const lengths = yearTable.get(year);
  if (!lengths) {
    throw new DateError(
      `BS year ${year} is outside the supported range ${MIN_BS_YEAR}-${MAX_BS_YEAR}`,
    );
  }
  return lengths;
}

export function daysInBsMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new DateError(`BS month must be 1-12, got ${month}`);
  }
  return monthLengths(year)[month - 1] as number;
}

export function isValidBsDate(date: BsDate): boolean {
  const { year, month, day } = date;
  if (![year, month, day].every(Number.isInteger)) return false;
  if (year < MIN_BS_YEAR || year > MAX_BS_YEAR) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInBsMonth(year, month);
}

export function isValidAdDate({ year, month, day }: AdDate): boolean {
  if (![year, month, day].every(Number.isInteger)) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function assertValidBs(date: BsDate): void {
  if (!isValidBsDate(date)) {
    throw new DateError(`Invalid BS date: ${date.year}-${date.month}-${date.day}`);
  }
}

function assertValidAd(date: AdDate): void {
  if (!isValidAdDate(date)) {
    throw new DateError(`Invalid AD date: ${date.year}-${date.month}-${date.day}`);
  }
}

/** Convert a BS date to the equivalent AD date. */
export function bsToAd(bs: BsDate): AdDate {
  assertValidBs(bs);

  let offset = yearStartOffset.get(bs.year) as number;
  const lengths = monthLengths(bs.year);
  for (let m = 0; m < bs.month - 1; m++) offset += lengths[m] as number;
  offset += bs.day - 1;

  const utc = new Date((EPOCH_AD_DAYS + offset) * MS_PER_DAY);
  return { year: utc.getUTCFullYear(), month: utc.getUTCMonth() + 1, day: utc.getUTCDate() };
}

/** Convert an AD date to the equivalent BS date. */
export function adToBs(ad: AdDate): BsDate {
  assertValidAd(ad);

  const offset = Date.UTC(ad.year, ad.month - 1, ad.day) / MS_PER_DAY - EPOCH_AD_DAYS;
  if (offset < 0 || offset >= TOTAL_DAYS) {
    throw new DateError(
      `AD date ${formatAdDate(ad)} is outside the supported range (BS ${MIN_BS_YEAR}-${MAX_BS_YEAR})`,
    );
  }

  let year = MIN_BS_YEAR;
  while (offset >= (yearStartOffset.get(year + 1) as number)) year++;

  let remaining = offset - (yearStartOffset.get(year) as number);
  const lengths = monthLengths(year);
  let month = 0;
  while (remaining >= (lengths[month] as number)) {
    remaining -= lengths[month] as number;
    month++;
  }
  return { year, month: month + 1, day: remaining + 1 };
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** "2081-04-01" */
export function formatBsDate(bs: BsDate): string {
  return `${pad(bs.year, 4)}-${pad(bs.month, 2)}-${pad(bs.day, 2)}`;
}

/** "1 Shrawan 2081" or "१ श्रावण २०८१" is added with Nepali numerals in the next commit. */
export function formatBsDateLong(bs: BsDate): string {
  assertValidBs(bs);
  return `${bs.day} ${BS_MONTHS_EN[bs.month - 1]} ${bs.year}`;
}

/** "१ श्रावण २०८१" */
export function formatBsDateLongNe(bs: BsDate): string {
  assertValidBs(bs);
  return `${toNepaliDigits(bs.day)} ${BS_MONTHS_NE[bs.month - 1]} ${toNepaliDigits(bs.year)}`;
}

/** "2024-07-16" */
export function formatAdDate(ad: AdDate): string {
  return `${pad(ad.year, 4)}-${pad(ad.month, 2)}-${pad(ad.day, 2)}`;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseParts(text: string): [number, number, number] {
  const match = DATE_PATTERN.exec(text.trim());
  if (!match) throw new DateError(`Expected a date like YYYY-MM-DD, got "${text}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function parseBsDate(text: string): BsDate {
  const [year, month, day] = parseParts(text);
  const bs = { year, month, day };
  assertValidBs(bs);
  return bs;
}

export function parseAdDate(text: string): AdDate {
  const [year, month, day] = parseParts(text);
  const ad = { year, month, day };
  assertValidAd(ad);
  return ad;
}

/** Compare two BS dates: negative if a is earlier, 0 if equal, positive if later. */
export function compareBsDates(a: BsDate, b: BsDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export interface FiscalYear {
  /** BS year in which the fiscal year starts (Shrawan 1). */
  startYear: number;
  /** "2081/82" */
  label: string;
  start: BsDate;
  end: BsDate;
}

/** Fiscal year runs from Shrawan 1 to the last day of Asar of the next BS year. */
export function getFiscalYear(startYear: number): FiscalYear {
  const endYear = startYear + 1;
  if (startYear < MIN_BS_YEAR || endYear > MAX_BS_YEAR) {
    throw new DateError(
      `Fiscal year ${startYear}/${pad(endYear % 100, 2)} is outside the supported range`,
    );
  }
  return {
    startYear,
    label: `${startYear}/${pad(endYear % 100, 2)}`,
    start: { year: startYear, month: FISCAL_YEAR_START_MONTH, day: 1 },
    end: { year: endYear, month: 3, day: daysInBsMonth(endYear, 3) },
  };
}

/** The fiscal year that contains the given BS date. */
export function fiscalYearOf(bs: BsDate): FiscalYear {
  assertValidBs(bs);
  return getFiscalYear(bs.month >= FISCAL_YEAR_START_MONTH ? bs.year : bs.year - 1);
}

/** Today's calendar date in Nepal (Asia/Kathmandu, UTC+5:45), regardless of server timezone. */
export function todayAdInNepal(now: Date = new Date()): AdDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

export function todayBsInNepal(now: Date = new Date()): BsDate {
  return adToBs(todayAdInNepal(now));
}
