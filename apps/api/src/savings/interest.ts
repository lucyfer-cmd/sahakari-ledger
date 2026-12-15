import { roundDiv } from "../lib/math";
import { daysBetween } from "../lib/dates";

export interface BalanceChange {
  /** Calendar date (UTC midnight). */
  date: Date;
  /** Paisa added (positive) or removed (negative). */
  delta: bigint;
}

const DAYS_IN_YEAR = 365n;

/**
 * Interest on the daily closing balance: for every day from `from` to `to`
 * (both included) take that day's closing balance, add them up, and apply the
 * yearly rate once at the end, so rounding happens only once.
 */
export function calculateInterest(params: {
  changes: BalanceChange[];
  from: Date;
  to: Date;
  rateBp: number;
}): bigint {
  const { from, to, rateBp } = params;
  if (to.getTime() < from.getTime()) throw new RangeError("'to' must not be before 'from'");

  const changes = [...params.changes]
    .filter((change) => change.date.getTime() <= to.getTime())
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  let balance = 0n;
  let index = 0;
  while (
    index < changes.length &&
    (changes[index] as BalanceChange).date.getTime() < from.getTime()
  ) {
    balance += (changes[index] as BalanceChange).delta;
    index++;
  }

  let balanceDays = 0n;
  let cursor = from;
  for (; index < changes.length; index++) {
    const change = changes[index] as BalanceChange;
    // The balance before this change applies to the days up to the day before it.
    balanceDays += balance * BigInt(daysBetween(cursor, change.date));
    balance += change.delta;
    cursor = change.date;
  }
  balanceDays += balance * BigInt(daysBetween(cursor, to) + 1);

  if (balanceDays <= 0n) return 0n;
  return roundDiv(balanceDays * BigInt(rateBp), 10_000n * DAYS_IN_YEAR);
}

/** Tax deducted at source on an interest amount. */
export function calculateTds(interest: bigint, tdsRateBp: number): bigint {
  return roundDiv(interest * BigInt(tdsRateBp), 10_000n);
}
