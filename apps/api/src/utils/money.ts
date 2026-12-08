import { fromNepaliDigits, toNepaliDigits } from "./nepali-numerals";

/**
 * Nepali rupee (NPR) utilities.
 *
 * Amounts are integer paisa held in a bigint (1 rupee = 100 paisa), never floats,
 * so addition and subtraction are always exact.
 * - Strings are the only accepted text input, so a float never sneaks in.
 * - Grouping follows the Nepali lakh/crore system: 12,34,56,789.
 */

/** Integer number of paisa. 1 rupee = 100n. */
export type Paisa = bigint;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

export interface FormatNprOptions {
  /** "en" -> "Rs. 1,23,456.78", "ne" -> "रू १,२३,४५६.७८". Default "en". */
  locale?: "en" | "ne";
  /** Include the currency symbol. Default true. */
  symbol?: boolean;
  /** "always" shows .00, "auto" drops it for whole rupees. Default "always". */
  decimals?: "always" | "auto";
  /** "minus" -> -Rs. 5.00, "parentheses" -> (Rs. 5.00). Default "minus". */
  negative?: "minus" | "parentheses";
}

/** Group digits Nepali style: "1234567" -> "12,34,567". */
export function groupLakhCrore(digits: string): string {
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups: string[] = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) groups.unshift(rest);
  return [...groups, lastThree].join(",");
}

/** Plain decimal string for storage and APIs: 123456n -> "1234.56". */
export function paisaToDecimalString(paisa: Paisa): string {
  const negative = paisa < 0n;
  const abs = negative ? -paisa : paisa;
  const rupees = abs / 100n;
  const rest = abs % 100n;
  return `${negative ? "-" : ""}${rupees}.${String(rest).padStart(2, "0")}`;
}

export function formatNpr(paisa: Paisa, options: FormatNprOptions = {}): string {
  const { locale = "en", symbol = true, decimals = "always", negative = "minus" } = options;

  const isNegative = paisa < 0n;
  const abs = isNegative ? -paisa : paisa;
  const rupees = abs / 100n;
  const rest = abs % 100n;

  let body = groupLakhCrore(rupees.toString());
  if (decimals === "always" || rest !== 0n) body += `.${String(rest).padStart(2, "0")}`;
  if (locale === "ne") body = toNepaliDigits(body);

  const prefix = symbol ? (locale === "ne" ? "रू " : "Rs. ") : "";
  const text = prefix + body;

  if (!isNegative) return text;
  return negative === "parentheses" ? `(${text})` : `-${text}`;
}

const CURRENCY_PREFIX = /^(?:rs\.?|npr|nrs\.?|रू|रु)\s*/i;

/**
 * Parse text such as "Rs. 12,34,567.89", "रू १२,३४,५६७.८९", "-500", "(500.50)" into paisa.
 * At most two decimal places are accepted; anything else throws MoneyError.
 */
export function parseNpr(input: string): Paisa {
  let text = fromNepaliDigits(input).trim();

  // At most one sign is allowed: a leading "-", a "-" after the currency, or (parentheses).
  let signs = 0;
  if (text.startsWith("(") && text.endsWith(")")) {
    signs++;
    text = text.slice(1, -1).trim();
  }
  if (text.startsWith("-")) {
    signs++;
    text = text.slice(1).trim();
  }
  text = text.replace(CURRENCY_PREFIX, "");
  if (text.startsWith("-")) {
    signs++;
    text = text.slice(1).trim();
  }
  if (signs > 1) throw new MoneyError(`Not a valid amount: "${input}"`);
  const negative = signs === 1;
  text = text.replace(/,/g, "");

  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new MoneyError(`Not a valid amount: "${input}"`);

  const rupees = BigInt(match[1] as string);
  const paise = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  const total = rupees * 100n + paise;
  return negative ? -total : total;
}

const ONES = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function wordsBelowHundred(n: number): string {
  if (n < 20) return ONES[n] as string;
  const tens = TENS[Math.floor(n / 10)] as string;
  return n % 10 === 0 ? tens : `${tens} ${ONES[n % 10]}`;
}

function wordsBelowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest > 0) parts.push(wordsBelowHundred(rest));
  return parts.join(" ");
}

/** Words for a positive whole number using Nepali units: Thousand, Lakh, Crore. */
function wordsPositive(n: number): string {
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor(n / 100_000) % 100;
  const thousand = Math.floor(n / 1_000) % 100;
  const below = n % 1_000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${wordsPositive(crore)} Crore`);
  if (lakh > 0) parts.push(`${wordsBelowHundred(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${wordsBelowHundred(thousand)} Thousand`);
  if (below > 0) parts.push(wordsBelowThousand(below));
  return parts.join(" ");
}

const MAX_WORDS_RUPEES = 1_000_000_000_000_000n; // 10^15

/**
 * Amount in words for cheques and receipts, e.g.
 * 12345678n -> "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Paisa Seventy Eight Only".
 */
export function amountInWords(paisa: Paisa): string {
  if (paisa < 0n) throw new MoneyError("Amount in words needs a non-negative amount");
  const rupees = paisa / 100n;
  const paise = Number(paisa % 100n);
  if (rupees >= MAX_WORDS_RUPEES) throw new MoneyError("Amount is too large to write in words");

  const rupeeWords = rupees === 0n ? "" : wordsPositive(Number(rupees));
  const paiseWords = paise === 0 ? "" : wordsBelowHundred(paise);

  if (!rupeeWords && !paiseWords) return "Rupees Zero Only";
  const parts: string[] = [];
  if (rupeeWords) parts.push(`Rupees ${rupeeWords}`);
  if (paiseWords) parts.push(`${rupeeWords ? "and " : ""}Paisa ${paiseWords}`);
  return `${parts.join(" ")} Only`;
}
