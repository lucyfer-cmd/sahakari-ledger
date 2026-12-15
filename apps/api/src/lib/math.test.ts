import { describe, expect, it } from "vitest";
import { roundDiv, toBigInt } from "./math";

describe("roundDiv", () => {
  it("rounds halves up", () => {
    expect(roundDiv(5n, 2n)).toBe(3n);
    expect(roundDiv(4n, 2n)).toBe(2n);
    expect(roundDiv(7n, 3n)).toBe(2n);
    expect(roundDiv(8n, 3n)).toBe(3n);
    expect(roundDiv(0n, 7n)).toBe(0n);
  });

  it("rejects bad input", () => {
    expect(() => roundDiv(1n, 0n)).toThrow(RangeError);
    expect(() => roundDiv(-1n, 2n)).toThrow(RangeError);
  });
});

describe("toBigInt", () => {
  it("accepts the shapes databases return", () => {
    expect(toBigInt(5n)).toBe(5n);
    expect(toBigInt(7)).toBe(7n);
    expect(toBigInt("123456789012345678")).toBe(123456789012345678n);
    expect(toBigInt("42.00")).toBe(42n);
    expect(toBigInt({ toString: () => "99" })).toBe(99n);
    expect(toBigInt(null)).toBe(0n);
    expect(toBigInt(undefined)).toBe(0n);
  });
});
