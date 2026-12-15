const NEPALI_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"] as const;

/** "2081" -> "२०८१". Characters that are not ASCII digits are left unchanged. */
export function toNepaliDigits(text: string | number | bigint): string {
  return String(text).replace(/[0-9]/g, (d) => NEPALI_DIGITS[Number(d)] as string);
}

/** "२०८१" -> "2081". Characters that are not Nepali digits are left unchanged. */
export function fromNepaliDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) =>
    String(NEPALI_DIGITS.indexOf(d as (typeof NEPALI_DIGITS)[number])),
  );
}
