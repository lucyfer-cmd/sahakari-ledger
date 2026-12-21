import { fromNepaliDigits } from "../utils/nepali-numerals";

export type RecordPrefix = "M" | "S" | "L" | "J";

export interface ParsedNumberSearch {
  prefix?: RecordPrefix;
  number: number;
}

const NUMBER_SEARCH = /^(?:([MSLJ])\s*[-#]?\s*)?(\d{1,9})$/i;

/**
 * Parse a search term like "12", "००१२", "M-0012", "s-5" or "L0003" into its
 * optional record prefix and positive integer number. Returns null when the query
 * is free text (such as a member name or phone number with hyphens).
 */
export function parseNumberSearch(raw: string): ParsedNumberSearch | null {
  const normalized = fromNepaliDigits(raw).trim();
  const match = NUMBER_SEARCH.exec(normalized);
  if (!match) return null;

  const number = Number(match[2]);
  if (!Number.isSafeInteger(number) || number <= 0) return null;

  const prefix = match[1]?.toUpperCase() as RecordPrefix | undefined;
  return prefix ? { prefix, number } : { number };
}
