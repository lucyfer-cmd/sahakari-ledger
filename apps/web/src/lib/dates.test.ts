import { describe, expect, it } from "vitest";
import { addDaysIso } from "./dates";

describe("addDaysIso", () => {
  it("adds and subtracts days within the same month", () => {
    expect(addDaysIso("2026-12-09", 5)).toBe("2026-12-14");
    expect(addDaysIso("2026-12-09", -8)).toBe("2026-12-01");
  });

  it("rolls cleanly across month, year and leap-year boundaries", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDaysIso("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysIso("2025-02-28", 1)).toBe("2025-03-01");
  });
});
