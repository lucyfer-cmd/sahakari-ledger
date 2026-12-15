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
  type TestUser,
} from "../test/helpers";

async function journalLines(entryNo: number) {
  const entry = await prisma.journalEntry.findUniqueOrThrow({
    where: { entryNo },
    include: { lines: { include: { account: true } } },
  });
  return entry.lines
    .map((line) => ({ code: line.account.code, debit: line.debit, credit: line.credit }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

describe.skipIf(!hasDatabase)("savings API", () => {
  let admin: TestUser;
  let collector: TestUser;
  let accountId: string;
  let memberId: string;

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    collector = await createUser("COLLECTOR");
    const member = await createMember(admin);
    memberId = member.id;
    accountId = (await openAccount(admin, memberId)).id;
  });
  afterAll(() => prisma.$disconnect());

  const post = (path: string, user: TestUser, body: unknown) =>
    api()
      .post(path)
      .set("Cookie", user.cookie)
      .send(body as object);

  describe("opening an account", () => {
    it("needs a valid rate, an existing and active member, and a manager", async () => {
      expect(
        (await post("/api/savings/accounts", admin, { memberId, interestRate: "abc" })).status,
      ).toBe(400);
      expect(
        (await post("/api/savings/accounts", admin, { memberId, interestRate: "101" })).status,
      ).toBe(400);
      expect(
        (
          await post("/api/savings/accounts", admin, {
            memberId: "3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b",
            interestRate: "6",
          })
        ).status,
      ).toBe(404);
      expect(
        (await post("/api/savings/accounts", collector, { memberId, interestRate: "6" })).status,
      ).toBe(403);

      const idle = await createMember(admin);
      await post(`/api/members/${idle.id}/status`, admin, { status: "INACTIVE" });
      const res = await post("/api/savings/accounts", admin, {
        memberId: idle.id,
        interestRate: "6",
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("MEMBER_INACTIVE");
    });
  });

  describe("deposits", () => {
    it("adds to the balance and records a balanced journal entry", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/deposit`, collector, {
        amount: "1500.75",
        date: daysAgo(5),
      });

      expect(res.status).toBe(201);
      expect(res.body.transaction).toMatchObject({
        type: "DEPOSIT",
        amount: "1500.75",
        balance: "1500.75",
        date: daysAgo(5),
      });

      const lines = await journalLines(res.body.transaction.journalEntryNo);
      expect(lines).toEqual([
        { code: "1010", debit: 150075n, credit: 0n },
        { code: "2010", debit: 0n, credit: 150075n },
      ]);
    });

    it("defaults to today", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/deposit`, collector, {
        amount: "10",
      });
      expect(res.status).toBe(201);
      expect(res.body.transaction.date).toBe(daysAgo(0));
    });

    it("rejects bad amounts, future dates and dates before the account opened", async () => {
      for (const amount of ["0", "-5", "10.555", "abc", "1,000"]) {
        expect(
          (await post(`/api/savings/accounts/${accountId}/deposit`, admin, { amount })).status,
          amount,
        ).toBe(400);
      }
      // JSON numbers are refused so a float can never sneak in.
      expect(
        (await post(`/api/savings/accounts/${accountId}/deposit`, admin, { amount: 10.5 })).status,
      ).toBe(400);
      expect(
        (
          await post(`/api/savings/accounts/${accountId}/deposit`, admin, {
            amount: "10",
            date: daysAgo(-1),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await post(`/api/savings/accounts/${accountId}/deposit`, admin, {
            amount: "10",
            date: daysAgo(400),
          })
        ).status,
      ).toBe(400);
    });

    it("is refused for an inactive member's account", async () => {
      const other = await createMember(admin);
      const otherAccount = await openAccount(admin, other.id);
      await post(`/api/members/${other.id}/status`, admin, { status: "INACTIVE" });
      expect(
        (await post(`/api/savings/accounts/${otherAccount.id}/deposit`, admin, { amount: "5" }))
          .status,
      ).toBe(409);
    });
  });

  describe("withdrawals", () => {
    beforeEach(async () => {
      await deposit(admin, accountId, "1000", daysAgo(20));
    });

    it("subtracts from the balance and records a balanced journal entry", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
        amount: "250.25",
        date: daysAgo(3),
      });

      expect(res.status).toBe(201);
      expect(res.body.transaction.balance).toBe("749.75");
      expect(await journalLines(res.body.transaction.journalEntryNo)).toEqual([
        { code: "1010", debit: 0n, credit: 25025n },
        { code: "2010", debit: 25025n, credit: 0n },
      ]);
    });

    it("allows emptying the account exactly", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
        amount: "1000",
      });
      expect(res.status).toBe(201);
      expect(res.body.transaction.balance).toBe("0.00");
    });

    it("refuses to overdraw, reporting the balance", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
        amount: "1000.01",
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("INSUFFICIENT_FUNDS");
      expect(res.body.error.details).toEqual({ balance: "1000.00" });
    });

    it("is for managers only", async () => {
      expect(
        (await post(`/api/savings/accounts/${accountId}/withdraw`, collector, { amount: "1" }))
          .status,
      ).toBe(403);
    });

    it("cannot be dated before the account's latest transaction", async () => {
      const res = await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
        amount: "1",
        date: daysAgo(30),
      });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("BACKDATED_WITHDRAWAL");
    });

    it("never lets simultaneous withdrawals spend the same money twice", async () => {
      const results = await Promise.all(
        Array.from({ length: 6 }, () =>
          post(`/api/savings/accounts/${accountId}/withdraw`, admin, { amount: "300" }),
        ),
      );
      const statuses = results.map((r) => r.status).sort();

      expect(statuses.filter((s) => s === 201)).toHaveLength(3);
      expect(statuses.filter((s) => s === 409)).toHaveLength(3);

      const account = await prisma.savingsAccount.findUniqueOrThrow({ where: { id: accountId } });
      expect(account.balance).toBe(10_000n); // Rs 1,000 - 3 x Rs 300 = Rs 100
    });
  });

  describe("statement and list", () => {
    it("shows a running balance in order", async () => {
      await deposit(admin, accountId, "500", daysAgo(10));
      await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
        amount: "120",
        date: daysAgo(8),
      });
      await deposit(admin, accountId, "50.50", daysAgo(2));

      const res = await api()
        .get(`/api/savings/accounts/${accountId}`)
        .set("Cookie", collector.cookie);

      expect(res.status).toBe(200);
      expect(res.body.account.balance).toBe("430.50");
      expect(
        res.body.account.transactions.map((t: { type: string; balanceAfter: string }) => [
          t.type,
          t.balanceAfter,
        ]),
      ).toEqual([
        ["DEPOSIT", "500.00"],
        ["WITHDRAWAL", "380.00"],
        ["DEPOSIT", "430.50"],
      ]);
    });

    it("lists accounts and searches by member", async () => {
      const second = await createMember(admin, { fullName: "Gita Devi Rai" });
      await openAccount(admin, second.id);

      const all = await api().get("/api/savings/accounts").set("Cookie", collector.cookie);
      expect(all.body.total).toBe(2);

      const found = await api()
        .get("/api/savings/accounts?search=gita")
        .set("Cookie", collector.cookie);
      expect(found.body.items).toHaveLength(1);
      expect(found.body.items[0].member.fullName).toBe("Gita Devi Rai");
    });
  });

  describe("interest and TDS", () => {
    const periodA = { from: daysAgo(60), to: daysAgo(31) }; // 30 days
    const periodB = { from: daysAgo(30), to: daysAgo(1) }; // 30 days

    beforeEach(async () => {
      await deposit(admin, accountId, "100000", daysAgo(90));
    });

    it("previews without changing anything", async () => {
      const res = await post("/api/savings/interest/preview", admin, periodA);

      expect(res.status).toBe(200);
      expect(res.body.result).toMatchObject({
        posted: false,
        tdsRate: "5.00",
        accountsCount: 1,
        grossTotal: "493.15", // 100,000 x 6% x 30 / 365
        tdsTotal: "24.66", // 5% of 493.15, rounded
        netTotal: "468.49",
      });
      const runs = await prisma.interestRun.count();
      const account = await prisma.savingsAccount.findUniqueOrThrow({ where: { id: accountId } });
      expect(runs).toBe(0);
      expect(account.balance).toBe(10_000_000n);
    });

    it("posts the net interest, the TDS and a balanced journal entry", async () => {
      const res = await post("/api/savings/interest/post", admin, periodA);

      expect(res.status).toBe(201);
      expect(res.body.result.posted).toBe(true);
      expect(await journalLines(res.body.result.journalEntryNo)).toEqual([
        { code: "2010", debit: 0n, credit: 46_849n }, // net to the member
        { code: "2030", debit: 0n, credit: 2_466n }, // TDS owed to the tax office
        { code: "5010", debit: 49_315n, credit: 0n }, // the cooperative's expense
      ]);

      const account = await api()
        .get(`/api/savings/accounts/${accountId}`)
        .set("Cookie", admin.cookie);
      expect(account.body.account.balance).toBe("100468.49");
      const interestRow = account.body.account.transactions.find(
        (t: { type: string }) => t.type === "INTEREST",
      );
      expect(interestRow).toMatchObject({ amount: "468.49", date: periodA.to });
    });

    it("compounds: the next period earns interest on the interest already credited", async () => {
      await post("/api/savings/interest/post", admin, periodA);
      const res = await post("/api/savings/interest/preview", admin, periodB);

      // (100,000 + 468.49) x 6% x 30 / 365 = 495.46
      expect(res.body.result.grossTotal).toBe("495.46");
    });

    it("posts a period only once", async () => {
      await post("/api/savings/interest/post", admin, periodA);

      const again = await post("/api/savings/interest/post", admin, periodA);
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe("INTEREST_ALREADY_POSTED");

      const overlap = await post("/api/savings/interest/post", admin, {
        from: daysAgo(40),
        to: daysAgo(20),
      });
      expect(overlap.status).toBe(409);
    });

    it("locks transactions dated inside a posted period", async () => {
      await post("/api/savings/interest/post", admin, periodA);

      const locked = await post(`/api/savings/accounts/${accountId}/deposit`, admin, {
        amount: "5",
        date: daysAgo(45),
      });
      expect(locked.status).toBe(409);
      expect(locked.body.error.code).toBe("PERIOD_CLOSED");

      const open = await post(`/api/savings/accounts/${accountId}/deposit`, admin, {
        amount: "5",
        date: daysAgo(10),
      });
      expect(open.status).toBe(201);
    });

    it("rejects bad periods and periods with nothing to pay", async () => {
      expect(
        (await post("/api/savings/interest/preview", admin, { from: daysAgo(1), to: daysAgo(10) }))
          .status,
      ).toBe(400);
      expect(
        (await post("/api/savings/interest/preview", admin, { from: daysAgo(10), to: daysAgo(-3) }))
          .status,
      ).toBe(400);

      const empty = await post("/api/savings/interest/post", admin, {
        from: daysAgo(300),
        to: daysAgo(280),
      });
      expect(empty.status).toBe(400);
      expect(empty.body.error.code).toBe("NOTHING_TO_POST");
    });

    it("is for managers only, and posted runs can be listed", async () => {
      expect((await post("/api/savings/interest/preview", collector, periodA)).status).toBe(403);
      expect((await post("/api/savings/interest/post", collector, periodA)).status).toBe(403);

      await post("/api/savings/interest/post", admin, periodA);
      const runs = await api().get("/api/savings/interest/runs").set("Cookie", admin.cookie);
      expect(runs.body.runs).toHaveLength(1);
      expect(runs.body.runs[0]).toMatchObject({
        from: periodA.from,
        to: periodA.to,
        grossTotal: "493.15",
        tdsTotal: "24.66",
      });
    });
  });
});
