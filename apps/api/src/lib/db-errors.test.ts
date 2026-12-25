import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./db-errors";

describe("isUniqueViolation", () => {
  it("recognises Prisma's unique constraint error", () => {
    expect(isUniqueViolation({ code: "P2002", meta: { target: ["email"] } })).toBe(true);
  });

  it("ignores other Prisma errors", () => {
    expect(isUniqueViolation({ code: "P2025" })).toBe(false);
  });

  it("ignores values that are not error objects", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
    expect(isUniqueViolation("P2002")).toBe(false);
    expect(isUniqueViolation(new Error("boom"))).toBe(false);
  });
});
