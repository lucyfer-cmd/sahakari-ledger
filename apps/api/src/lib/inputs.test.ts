import { describe, expect, it } from "vitest";
import { amountSchema, idSchema, isoDateSchema, ratePercentSchema } from "./inputs";

describe("isoDateSchema", () => {
  it("accepts real dates the BS calendar covers", () => {
    expect(isoDateSchema.parse("2026-12-09")).toBe("2026-12-09");
    expect(isoDateSchema.parse(" 2026-12-09 ")).toBe("2026-12-09");
  });

  it("rejects badly shaped text", () => {
    expect(isoDateSchema.safeParse("09-12-2026").success).toBe(false);
    expect(isoDateSchema.safeParse("2026/12/09").success).toBe(false);
    expect(isoDateSchema.safeParse("").success).toBe(false);
  });

  it("rejects impossible dates and dates outside the calendar", () => {
    expect(isoDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(isoDateSchema.safeParse("2026-13-01").success).toBe(false);
    expect(isoDateSchema.safeParse("1900-01-01").success).toBe(false);
    expect(isoDateSchema.safeParse("2040-01-01").success).toBe(false);
  });
});

describe("amountSchema", () => {
  it("turns text into paisa", () => {
    expect(amountSchema.parse("1500")).toBe(150000n);
    expect(amountSchema.parse("1500.5")).toBe(150050n);
    expect(amountSchema.parse("0.01")).toBe(1n);
  });

  it("rejects zero, negatives and more than two decimals", () => {
    expect(amountSchema.safeParse("0").success).toBe(false);
    expect(amountSchema.safeParse("0.00").success).toBe(false);
    expect(amountSchema.safeParse("-5").success).toBe(false);
    expect(amountSchema.safeParse("1.234").success).toBe(false);
  });

  it("rejects numbers, grouping and currency symbols", () => {
    expect(amountSchema.safeParse(1500).success).toBe(false);
    expect(amountSchema.safeParse("1,500").success).toBe(false);
    expect(amountSchema.safeParse("Rs. 1500").success).toBe(false);
  });
});

describe("ratePercentSchema", () => {
  it("returns basis points", () => {
    expect(ratePercentSchema.parse("12")).toBe(1200);
    expect(ratePercentSchema.parse("7.25")).toBe(725);
    expect(ratePercentSchema.parse("7.5")).toBe(750);
    expect(ratePercentSchema.parse("0")).toBe(0);
    expect(ratePercentSchema.parse("100")).toBe(10_000);
  });

  it("rejects rates above 100% and badly shaped text", () => {
    expect(ratePercentSchema.safeParse("100.01").success).toBe(false);
    expect(ratePercentSchema.safeParse("150").success).toBe(false);
    expect(ratePercentSchema.safeParse("7.255").success).toBe(false);
    expect(ratePercentSchema.safeParse("abc").success).toBe(false);
  });
});

describe("idSchema", () => {
  it("accepts UUIDs only", () => {
    expect(idSchema.safeParse("3f1c7f9e-8a2b-4c3d-9e4f-5a6b7c8d9e0f").success).toBe(true);
    expect(idSchema.safeParse("123").success).toBe(false);
  });
});
