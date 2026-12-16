import { describe, expect, it, vi } from "vitest";
import { ACCOUNT_CODES, DEFAULT_CHART, ensureChartOfAccounts } from "./accounts";

describe("DEFAULT_CHART", () => {
  it("covers every named ACCOUNT_CODE with a unique 4-digit code", () => {
    const codes = DEFAULT_CHART.map((account) => account.code);
    expect(new Set(codes).size).toBe(codes.length);

    for (const code of Object.values(ACCOUNT_CODES)) {
      expect(codes).toContain(code);
    }
    for (const account of DEFAULT_CHART) {
      expect(account.code).toMatch(/^\d{4}$/);
      expect(account.name.trim()).not.toBe("");
      expect(account.nameNe.trim()).not.toBe("");
    }
  });

  it("uses traditional cooperative account number ranges by type", () => {
    const prefixByType = {
      ASSET: "1",
      LIABILITY: "2",
      EQUITY: "3",
      INCOME: "4",
      EXPENSE: "5",
    } as const;

    for (const account of DEFAULT_CHART) {
      expect(account.code.startsWith(prefixByType[account.type])).toBe(true);
    }
  });
});

describe("ensureChartOfAccounts", () => {
  it("upserts every standard account by code so repeated runs are idempotent", async () => {
    const upsert = vi.fn().mockResolvedValue({});

    await ensureChartOfAccounts({ ledgerAccount: { upsert } } as never);

    expect(upsert).toHaveBeenCalledTimes(DEFAULT_CHART.length);
    for (const account of DEFAULT_CHART) {
      expect(upsert).toHaveBeenCalledWith({
        where: { code: account.code },
        update: { name: account.name, nameNe: account.nameNe, type: account.type },
        create: account,
      });
    }
  });
});
