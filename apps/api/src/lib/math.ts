/** Divide two non-negative bigints, rounding halves up: roundDiv(5n, 2n) === 3n. */
export function roundDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError("denominator must be positive");
  if (numerator < 0n) throw new RangeError("numerator must not be negative");
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** Turn a database value (bigint, number, string or Decimal) into a bigint. */
export function toBigInt(value: unknown): bigint {
  if (value === null || value === undefined) return 0n;
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.round(value));
  const text = String(value);
  const whole = text.includes(".") ? (text.split(".")[0] as string) : text;
  return BigInt(whole === "" || whole === "-" ? "0" : whole);
}
