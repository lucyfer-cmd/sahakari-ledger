import { describe, expect, it } from "vitest";
import { buildSchedule, scheduleTotals } from "./schedule";
import { isoToDbDate } from "../lib/dates";

describe("zero-interest and single-month loan edge cases", () => {
  const disbursedOn = isoToDbDate("2026-12-09");

  it("handles a 0% interest declining-balance loan without dividing by zero", () => {
    const items = buildSchedule({
      principal: 100_000n,
      rateBp: 0,
      termMonths: 3,
      method: "DECLINING",
      disbursedOn,
    });

    const totals = scheduleTotals(items);
    expect(totals.principal).toBe(100_000n);
    expect(totals.interest).toBe(0n);
    expect(items.map((i) => i.principalDue)).toEqual([33_333n, 33_333n, 33_334n]);
  });

  it("handles a 1-month term identically in flat and declining methods", () => {
    const flat = buildSchedule({
      principal: 120_000n,
      rateBp: 1200,
      termMonths: 1,
      method: "FLAT",
      disbursedOn,
    });
    const declining = buildSchedule({
      principal: 120_000n,
      rateBp: 1200,
      termMonths: 1,
      method: "DECLINING",
      disbursedOn,
    });

    expect(flat).toHaveLength(1);
    expect(declining).toHaveLength(1);
    expect(flat[0]?.principalDue).toBe(120_000n);
    expect(flat[0]?.interestDue).toBe(1_200n);
    expect(declining[0]?.principalDue).toBe(120_000n);
    expect(declining[0]?.interestDue).toBe(1_200n);
  });
});
