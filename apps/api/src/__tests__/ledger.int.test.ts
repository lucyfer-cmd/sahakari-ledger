import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma";
import {
  api,
  createMember,
  createUser,
  daysAgo,
  deposit,
  hasDatabase,
  openAccount,
  resetDatabase,
  seedCash,
  type TestUser,
} from "../test/helpers";

describe.skipIf(!hasDatabase)("ledger API and database safeguards", () => {
  let admin: TestUser;
  let accountant: TestUser;
  let collector: TestUser;

  const post = (path: string, user: TestUser, body?: unknown) =>
    api()
      .post(path)
      .set("Cookie", user.cookie)
      .send((body ?? {}) as object);
  const get = (path: string, user: TestUser) => api().get(path).set("Cookie", user.cookie);

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    accountant = await createUser("ACCOUNTANT");
    collector = await createUser("COLLECTOR");
  });
  afterAll(() => prisma.$disconnect());

  it("lists the standard chart of accounts", async () => {
    const res = await get("/api/ledger/accounts", accountant);
    expect(res.status).toBe(200);
    expect(res.body.accounts).toHaveLength(12);
    expect(res.body.accounts[0]).toMatchObject({
      code: "1010",
      name: "Cash in Hand",
      nameNe: "नगद मौज्दात",
      type: "ASSET",
    });
  });

  describe("manual journal entries", () => {
    const entry = (overrides: Record<string, unknown> = {}) => ({
      date: daysAgo(3),
      description: "Office rent",
      lines: [
        { account: "5020", debit: "15000" },
        { account: "1010", credit: "15000" },
      ],
      ...overrides,
    });

    it("saves a balanced entry and lists it with its lines", async () => {
      const res = await post("/api/ledger/journal", accountant, entry());
      expect(res.status).toBe(201);
      expect(res.body.entry.entryNo).toBe(1);

      const list = await get("/api/ledger/journal", accountant);
      expect(list.body.items[0]).toMatchObject({
        entryNo: 1,
        description: "Office rent",
        source: "MANUAL",
        totalAmount: "15000.00",
        date: daysAgo(3),
      });
      expect(list.body.items[0].lines).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ accountCode: "5020", debit: "15000.00", credit: "0.00" }),
          expect.objectContaining({ accountCode: "1010", debit: "0.00", credit: "15000.00" }),
        ]),
      );
    });

    it("refuses an unbalanced entry, saving nothing", async () => {
      const res = await post(
        "/api/ledger/journal",
        accountant,
        entry({
          lines: [
            { account: "5020", debit: "15000" },
            { account: "1010", credit: "14999.99" },
          ],
        }),
      );
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("UNBALANCED_ENTRY");
      expect(await prisma.journalEntry.count()).toBe(0);
    });

    it("refuses malformed entries", async () => {
      const bad = [
        entry({ lines: [{ account: "5020", debit: "5" }] }),
        entry({
          lines: [
            { account: "9999", debit: "5" },
            { account: "1010", credit: "5" },
          ],
        }),
        entry({
          lines: [
            { account: "5020", debit: "5", credit: "5" },
            { account: "1010", credit: "5" },
          ],
        }),
        entry({ lines: [{ account: "5020" }, { account: "1010", credit: "5" }] }),
        entry({ description: "" }),
        entry({ date: daysAgo(-1) }),
      ];
      for (const body of bad) {
        expect(
          (await post("/api/ledger/journal", accountant, body)).status,
          JSON.stringify(body),
        ).toBe(400);
      }
      expect(await prisma.journalEntry.count()).toBe(0);
    });

    it("is closed to collectors", async () => {
      expect((await post("/api/ledger/journal", collector, entry())).status).toBe(403);
      expect((await get("/api/ledger/journal", collector)).status).toBe(403);
    });

    it("filters by date range and source", async () => {
      await post("/api/ledger/journal", admin, entry({ date: daysAgo(30) }));
      await post("/api/ledger/journal", admin, entry({ date: daysAgo(3) }));

      expect((await get(`/api/ledger/journal?from=${daysAgo(10)}`, admin)).body.total).toBe(1);
      expect((await get(`/api/ledger/journal?to=${daysAgo(10)}`, admin)).body.total).toBe(1);
      expect((await get("/api/ledger/journal?source=LOAN", admin)).body.total).toBe(0);
    });
  });

  describe("trial balance", () => {
    it("always balances, and assets equal liabilities + equity + surplus", async () => {
      await seedCash(admin, "1000000");
      const member = await createMember(admin);
      const account = await openAccount(admin, member.id);
      await deposit(admin, account.id, "25000", daysAgo(20));
      await post(`/api/savings/accounts/${account.id}/withdraw`, admin, {
        amount: "4000.50",
        date: daysAgo(10),
      });
      await post("/api/ledger/journal", admin, {
        date: daysAgo(5),
        description: "Staff salary",
        lines: [
          { account: "5020", debit: "30000" },
          { account: "1010", credit: "30000" },
        ],
      });
      const loan = await post("/api/loans", admin, {
        memberId: member.id,
        principal: "50000",
        interestRate: "12",
        termMonths: 6,
        method: "FLAT",
        disbursedOn: daysAgo(60),
      });
      await post(`/api/loans/${loan.body.loan.id}/payments`, admin, { amount: "9500" });

      const res = await get("/api/reports/trial-balance", accountant);
      expect(res.status).toBe(200);
      const report = res.body.report;
      expect(report.balanced).toBe(true);
      expect(report.totalDebit).toBe(report.totalCredit);

      const balance = (code: string) =>
        report.accounts.find((a: { code: string }) => a.code === code);
      // Cash: 1,000,000 + 25,000 - 4,000.50 - 30,000 - 50,000 + 9,500
      expect(balance("1010").debitBalance).toBe("950499.50");
      // Loans: 50,000 less 8,500 of principal repaid (interest 1,000 of the 9,500 is income)
      expect(balance("1100").debitBalance).toBe("41500.00");
      expect(balance("2010").creditBalance).toBe("20999.50");
      expect(balance("3010").creditBalance).toBe("1000000.00");
      expect(balance("4010").creditBalance).toBe("1000.00");
      expect(balance("5020").debitBalance).toBe("30000.00");

      expect(report.summary).toEqual({
        assets: "991999.50",
        liabilities: "20999.50",
        equity: "1000000.00",
        income: "1000.00",
        expenses: "30000.00",
        surplus: "-29000.00",
      });
    });

    it("can be run as of an earlier date", async () => {
      await post("/api/ledger/journal", admin, {
        date: daysAgo(20),
        description: "Share capital",
        lines: [
          { account: "1010", debit: "5000" },
          { account: "3010", credit: "5000" },
        ],
      });
      await post("/api/ledger/journal", admin, {
        date: daysAgo(2),
        description: "Share capital",
        lines: [
          { account: "1010", debit: "700" },
          { account: "3010", credit: "700" },
        ],
      });

      const early = (await get(`/api/reports/trial-balance?asOf=${daysAgo(10)}`, admin)).body
        .report;
      const now = (await get("/api/reports/trial-balance", admin)).body.report;
      const cash = (report: { accounts: Array<{ code: string; debitBalance: string }> }) =>
        report.accounts.find((a) => a.code === "1010")?.debitBalance;

      expect(early.asOf).toBe(daysAgo(10));
      expect(cash(early)).toBe("5000.00");
      expect(cash(now)).toBe("5700.00");
      expect(early.balanced && now.balanced).toBe(true);
    });

    it("is for managers only", async () => {
      expect((await get("/api/reports/trial-balance", collector)).status).toBe(403);
    });
  });

  describe("the database itself protects the books", () => {
    async function twoAccounts() {
      const cash = await prisma.ledgerAccount.findUniqueOrThrow({ where: { code: "1010" } });
      const capital = await prisma.ledgerAccount.findUniqueOrThrow({ where: { code: "3010" } });
      return { cash, capital };
    }

    it("refuses to save an unbalanced entry even if the application tried", async () => {
      const { cash, capital } = await twoAccounts();
      await expect(
        prisma.journalEntry.create({
          data: {
            date: new Date(),
            description: "Sneaky",
            source: "MANUAL",
            createdById: admin.id,
            lines: {
              create: [
                { accountId: cash.id, debit: 1000n },
                { accountId: capital.id, credit: 900n },
              ],
            },
          },
        }),
      ).rejects.toThrow(/not balanced/);
      expect(await prisma.journalEntry.count()).toBe(0);
    });

    it("never allows a ledger entry to be edited or deleted", async () => {
      await post("/api/ledger/journal", admin, {
        date: daysAgo(1),
        description: "Real entry",
        lines: [
          { account: "1010", debit: "10" },
          { account: "3010", credit: "10" },
        ],
      });
      await expect(
        prisma.$executeRawUnsafe(`UPDATE journal_lines SET debit = 5 WHERE debit > 0`),
      ).rejects.toThrow(/cannot be changed or deleted/);
      await expect(prisma.$executeRawUnsafe(`DELETE FROM journal_lines`)).rejects.toThrow(
        /cannot be changed or deleted/,
      );
      await expect(
        prisma.$executeRawUnsafe(`UPDATE journal_entries SET description = 'x'`),
      ).rejects.toThrow(/cannot be changed or deleted/);
      await expect(prisma.$executeRawUnsafe(`DELETE FROM journal_entries`)).rejects.toThrow(
        /cannot be changed or deleted/,
      );
      expect(await prisma.journalEntry.count()).toBe(1);
    });

    it("never allows a savings balance below zero", async () => {
      const member = await createMember(admin);
      const account = await openAccount(admin, member.id);
      await expect(
        prisma.$executeRawUnsafe(
          `UPDATE savings_accounts SET balance = -1 WHERE id = '${account.id}'`,
        ),
      ).rejects.toThrow(/balance_check/);
    });

    it("never allows a line with both a debit and a credit", async () => {
      const { cash } = await twoAccounts();
      const entry = await prisma.journalEntry.create({
        data: {
          date: new Date(),
          description: "Valid",
          source: "MANUAL",
          createdById: admin.id,
          lines: {
            create: [
              { accountId: cash.id, debit: 5n },
              { accountId: cash.id, credit: 5n },
            ],
          },
        },
      });
      expect(entry.entryNo).toBe(1);
      await expect(
        prisma.journalLine.create({
          data: { entryId: entry.id, accountId: cash.id, debit: 5n, credit: 5n },
        }),
      ).rejects.toThrow(/amounts_check/);
    });
  });
});
