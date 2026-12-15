/** Human-friendly numbers: member M-0001, savings S-0001, loan L-0001, journal J-0001. */
export const formatNo = (prefix: "M" | "S" | "L" | "J", number: number): string =>
  `${prefix}-${String(number).padStart(4, "0")}`;
