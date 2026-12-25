import { describe, expect, it } from "vitest";
import { isoToDbDate } from "./dates";
import { assertNotFuture } from "./guards";
import { HttpError } from "../errors";

describe("assertNotFuture", () => {
  const today = isoToDbDate("2026-12-16");

  it("allows dates earlier than or equal to today", () => {
    expect(() => assertNotFuture(isoToDbDate("2026-12-01"), "date", today)).not.toThrow();
    expect(() => assertNotFuture(today, "date", today)).not.toThrow();
  });

  it("throws a field-level 400 VALIDATION_ERROR for future dates", () => {
    let caught: unknown;
    try {
      assertNotFuture(isoToDbDate("2026-12-17"), "disbursedOn", today);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpError);
    expect(caught).toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      details: [{ field: "disbursedOn", message: "cannot be in the future" }],
    });
  });
});
