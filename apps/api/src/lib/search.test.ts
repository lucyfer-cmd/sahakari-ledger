import { describe, expect, it } from "vitest";
import { parseNumberSearch } from "./search";

describe("parseNumberSearch", () => {
  it("parses plain ASCII and Nepali digits without a prefix", () => {
    expect(parseNumberSearch("12")).toEqual({ number: 12 });
    expect(parseNumberSearch("००१२")).toEqual({ number: 12 });
  });

  it("parses prefixed numbers like M-0007, s-5 and L0003", () => {
    expect(parseNumberSearch("M-0007")).toEqual({ prefix: "M", number: 7 });
    expect(parseNumberSearch("s-5")).toEqual({ prefix: "S", number: 5 });
    expect(parseNumberSearch("L0003")).toEqual({ prefix: "L", number: 3 });
    expect(parseNumberSearch("M-०००७")).toEqual({ prefix: "M", number: 7 });
  });

  it("returns null for zero, names, phone numbers and unrelated prefixes", () => {
    expect(parseNumberSearch("0")).toBeNull();
    expect(parseNumberSearch("0000")).toBeNull();
    expect(parseNumberSearch("Sita Sharma")).toBeNull();
    expect(parseNumberSearch("9841-123456")).toBeNull();
    expect(parseNumberSearch("X-0001")).toBeNull();
  });
});
