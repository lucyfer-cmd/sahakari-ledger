import { describe, expect, it } from "vitest";
import {
  interestPeriodSchema,
  listAccountsSchema,
  openAccountSchema,
  transactionSchema,
} from "./service";

const memberId = "3f1c7f9e-8a2b-4c3d-9e4f-5a6b7c8d9e0f";

describe("savings schemas", () => {
  it("parses openAccountSchema rate into basis points", () => {
    expect(openAccountSchema.parse({ memberId, interestRate: "6.75" })).toEqual({
      memberId,
      interestRate: 675,
    });
  });

  it("parses transactionSchema amount into paisa and trims blank notes to undefined", () => {
    expect(transactionSchema.parse({ amount: "2500.25", note: "   " })).toEqual({
      amount: 250025n,
      note: undefined,
    });
    expect(transactionSchema.parse({ amount: "100", note: " Counter deposit " })).toEqual({
      amount: 10000n,
      note: "Counter deposit",
    });
  });

  it("validates interestPeriodSchema and listAccountsSchema", () => {
    expect(interestPeriodSchema.parse({ from: "2026-11-01", to: "2026-11-30" })).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(interestPeriodSchema.safeParse({ from: "bad", to: "2026-11-30" }).success).toBe(false);

    expect(listAccountsSchema.parse({ search: " S-0002 ", memberId })).toEqual({
      page: 1,
      pageSize: 20,
      search: "S-0002",
      memberId,
    });
  });
});
