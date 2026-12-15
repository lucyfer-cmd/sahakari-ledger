import { addBsMonthsToDbDate } from "../lib/dates";
import { roundDiv } from "../lib/math";

export type LoanMethodName = "FLAT" | "DECLINING";

export interface ScheduleInput {
  principal: bigint;
  /** Yearly interest in basis points: 12.5% = 1250. */
  rateBp: number;
  termMonths: number;
  method: LoanMethodName;
  disbursedOn: Date;
}

export interface ScheduleItem {
  number: number;
  dueDate: Date;
  principalDue: bigint;
  interestDue: bigint;
}

const MONTHLY_DENOMINATOR = 10_000n * 12n; // basis points, then months

/**
 * Monthly repayment schedule. Installments fall on the same day of each following
 * Bikram Sambat month (clamped to the month's length).
 *
 * FLAT: interest is charged on the original principal for the whole term and
 *       split evenly, as is the principal.
 * DECLINING: equal monthly payments (EMI); each month's interest is charged on
 *       the balance still owed.
 *
 * Every amount is a whole number of paisa, the principal always adds up exactly,
 * and the last installment absorbs any rounding remainder.
 */
export function buildSchedule(input: ScheduleInput): ScheduleItem[] {
  const { principal, rateBp, termMonths, method, disbursedOn } = input;
  if (principal <= 0n) throw new RangeError("principal must be positive");
  if (!Number.isInteger(termMonths) || termMonths < 1)
    throw new RangeError("term must be at least 1 month");
  if (!Number.isInteger(rateBp) || rateBp < 0) throw new RangeError("rate must not be negative");

  const months = BigInt(termMonths);
  const items: ScheduleItem[] = [];
  const dueDateOf = (number: number) => addBsMonthsToDbDate(disbursedOn, number);

  if (method === "FLAT") {
    const totalInterest = roundDiv(principal * BigInt(rateBp) * months, MONTHLY_DENOMINATOR);
    const principalEach = principal / months;
    const interestEach = totalInterest / months;
    for (let number = 1; number <= termMonths; number++) {
      const last = number === termMonths;
      items.push({
        number,
        dueDate: dueDateOf(number),
        principalDue: last ? principal - principalEach * (months - 1n) : principalEach,
        interestDue: last ? totalInterest - interestEach * (months - 1n) : interestEach,
      });
    }
    return items;
  }

  // DECLINING balance with equal monthly payments.
  let emi: bigint;
  if (rateBp === 0) {
    emi = roundDiv(principal, months);
  } else {
    // The payment amount is a quote; the schedule itself is exact integer arithmetic.
    const monthlyRate = rateBp / 120_000;
    const emiPaisa =
      (Number(principal) * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -termMonths));
    emi = BigInt(Math.round(emiPaisa));
  }

  let balance = principal;
  for (let number = 1; number <= termMonths; number++) {
    const interest = roundDiv(balance * BigInt(rateBp), MONTHLY_DENOMINATOR);
    let principalPart = number === termMonths ? balance : emi - interest;
    if (principalPart < 0n) principalPart = 0n;
    if (principalPart > balance) principalPart = balance;
    items.push({
      number,
      dueDate: dueDateOf(number),
      principalDue: principalPart,
      interestDue: interest,
    });
    balance -= principalPart;
  }
  return items;
}

export function scheduleTotals(items: ScheduleItem[]) {
  const principal = items.reduce((sum, item) => sum + item.principalDue, 0n);
  const interest = items.reduce((sum, item) => sum + item.interestDue, 0n);
  return { principal, interest, total: principal + interest };
}
