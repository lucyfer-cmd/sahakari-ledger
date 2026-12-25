import { describe, expect, it } from "vitest";
import { formatNo } from "./format";

describe("formatNo", () => {
  it("pads numbers to four digits with the right prefix", () => {
    expect(formatNo("M", 1)).toBe("M-0001");
    expect(formatNo("S", 42)).toBe("S-0042");
    expect(formatNo("L", 999)).toBe("L-0999");
    expect(formatNo("J", 1234)).toBe("J-1234");
  });

  it("does not truncate numbers longer than four digits", () => {
    expect(formatNo("M", 12345)).toBe("M-12345");
  });
});
