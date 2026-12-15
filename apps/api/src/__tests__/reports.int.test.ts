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

describe.skipIf(!hasDatabase)("reports and dashboard", () => {
  let admin: TestUser;
  let collector: TestUser;
  let memberId: string;
  let accountId: string;

  const post = (path: string, user: TestUser, body?: unknown) =>
    api()
      .post(path)
      .set("Cookie", user.cookie)
      .send((body ?? {}) as object);
  const get = (path: string, user: TestUser) => api().get(path).set("Cookie", user.cookie);

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    collector = await createUser("COLLECTOR");
    memberId = (await createMember(admin, { fullName: "Sita Sharma" })).id;
    accountId = (await openAccount(admin, memberId)).id;
    await seedCash(admin);
  });
  afterAll(() => prisma.$disconnect());

  it("totals one day's collection across savings and loan repayments", async () => {
    await deposit(collector, accountId, "3000", daysAgo(0));
    await deposit(collector, accountId, "1200.50", daysAgo(0));
    await deposit(collector, accountId, "999", daysAgo(1));
    await post(`/api/savings/accounts/${accountId}/withdraw`, admin, {
      amount: "500",
      date: daysAgo(0),
    });
    const loan = await post("/api/loans", admin, {
      memberId,
      principal: "60000",
      interestRate: "12",
      termMonths: 6,
      method: "FLAT",
      disbursedOn: daysAgo(40),
    });
    await post(`/api/loans/${loan.body.loan.id}/payments`, collector, { amount: "10500" });

    const res = await get("/api/reports/daily-collection", admin);

    expect(res.status).toBe(200);
    expect(res.body.report.date).toBe(daysAgo(0));
    expect(res.body.report.totals).toEqual({
      deposits: "4200.50",
      withdrawals: "500.00",
      loanPrincipal: "9900.00",
      loanInterest: "600.00",
      loanRepayments: "10500.00",
      netCash: "14200.50", // 4,200.50 + 10,500 - 500
    });
    expect(res.body.report.savings).toHaveLength(3);
    expect(res.body.report.repayments).toHaveLength(1);

    const other = await get(`/api/reports/daily-collection?date=${daysAgo(1)}`, admin);
    expect(other.body.report.totals.deposits).toBe("999.00");
  });

  it("produces a member statement with savings and loans", async () => {
    await deposit(admin, accountId, "700", daysAgo(10));
    await post("/api/loans", admin, {
      memberId,
      principal: "30000",
      interestRate: "12",
      termMonths: 6,
      method: "FLAT",
      disbursedOn: daysAgo(70),
    });

    const res = await get(`/api/reports/member-statement/${memberId}`, admin);

    expect(res.status).toBe(200);
    const report = res.body.report;
    expect(report.member).toMatchObject({ fullName: "Sita Sharma", status: "ACTIVE" });
    expect(report.savingsAccounts[0]).toMatchObject({ balance: "700.00" });
    expect(report.savingsAccounts[0].transactions).toEqual([
      expect.objectContaining({ type: "DEPOSIT", amount: "700.00", balanceAfter: "700.00" }),
    ]);
    expect(report.loans[0]).toMatchObject({ principal: "30000.00", status: "ACTIVE" });
    expect(Number(report.loans[0].overdueAmount)).toBeGreaterThan(0);

    expect(
      (await get("/api/reports/member-statement/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b", admin))
        .status,
    ).toBe(404);
  });

  it("summarises the cooperative on the dashboard, for any staff member", async () => {
    await deposit(collector, accountId, "2500", daysAgo(0));
    const loan = await post("/api/loans", admin, {
      memberId,
      principal: "60000",
      interestRate: "12",
      termMonths: 6,
      method: "FLAT",
      disbursedOn: daysAgo(100),
    });
    await post(`/api/loans/${loan.body.loan.id}/payments`, collector, { amount: "10500" });

    const res = await get("/api/dashboard", collector);

    expect(res.status).toBe(200);
    expect(res.body.summary).toMatchObject({
      activeMembers: 1,
      savingsAccounts: 1,
      totalSavings: "2500.00",
      activeLoans: 1,
      loansOutstanding: "50100.00",
      todayDeposits: "2500.00",
      todayRepayments: "10500.00",
      overdueLoans: 1,
    });
    expect(Number(res.body.summary.overdueAmount)).toBeGreaterThan(0);
    expect(res.body.summary.recentEntries.length).toBeGreaterThan(0);
    expect(res.body.summary.recentEntries.length).toBeLessThanOrEqual(6);
  });
});
