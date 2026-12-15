/** Add (or subtract) days to a Gregorian "YYYY-MM-DD" date, without any timezone surprises. */
export function addDaysIso(iso: string, days: number): string {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
