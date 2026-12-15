import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma";
import {
  api,
  createMember,
  createUser,
  daysAgo,
  hasDatabase,
  openAccount,
  resetDatabase,
  seedCash,
  type TestUser,
} from "../test/helpers";

/**
 * Runs a few hundred random operations through the real API, then proves the books
 * still agree with themselves. If any money were created or lost anywhere, one of
 * these equalities would break.
 */
describe.skipIf(!hasDatabase)("accounting invariants after random activity", () => {
  let admin: TestUser;
  let collector: TestUser;

  beforeAll(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    collector = await createUser("COLLECTOR");
  }, 30_000);
  afterAll(() => prisma.$disconnect());

  it("keeps the ledger, subledgers and cash in agreement", async () => {
    let seed = 424242;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)] as T;
    const rupees = (min: number, max: number) =>
      `${Math.floor(random() * (max - min)) + min}.${String(Math.floor(random() * 100)).padStart(2, "0")}`;

    let cash = 0n;
    const paisa = (text: string) => BigInt(text.replace(".", ""));

    await seedCash(admin, "5000000.00");
    cash += 500_000_000n;

    const accounts: string[] = [];
    const loans: string[] = [];
    for (let i = 0; i < 6; i++) {
      const member = await createMember(admin);
      accounts.push((await openAccount(admin, member.id, String(5 + i), daysAgo(150))).id);
      const loan = await api()
        .post("/api/loans")
        .set("Cookie", admin.cookie)
        .send({
          memberId: member.id,
          principal: rupees(20000, 200000),
          interestRate: String(10 + i),
          termMonths: 6 + i * 3,
          method: i % 2 === 0 ? "FLAT" : "DECLINING",
          disbursedOn: daysAgo(40 + i * 10),
        });
      expect(loan.status, JSON.stringify(loan.body)).toBe(201);
      loans.push(loan.body.loan.id);
      cash -= paisa(
        (await api().get(`/api/loans/${loan.body.loan.id}`).set("Cookie", admin.cookie)).body.loan
          .principal,
      );
    }

    // First, deposits in an old period and one interest run over it.
    for (const id of accounts) {
      const amount = rupees(5000, 50000);
      const res = await api()
        .post(`/api/savings/accounts/${id}/deposit`)
        .set("Cookie", collector.cookie)
        .send({ amount, date: daysAgo(100) });
      expect(res.status).toBe(201);
      cash += paisa(amount);
    }
    const interest = await api()
      .post("/api/savings/interest/post")
      .set("Cookie", admin.cookie)
      .send({ from: daysAgo(100), to: daysAgo(50) });
    expect(interest.status, JSON.stringify(interest.body)).toBe(201);

    // Then lots of random activity after that period.
    for (let step = 0; step < 220; step++) {
      const roll = random();
      if (roll < 0.45) {
        const amount = rupees(10, 4000);
        const res = await api()
          .post(`/api/savings/accounts/${pick(accounts)}/deposit`)
          .set("Cookie", collector.cookie)
          .send({ amount, date: daysAgo(Math.floor(random() * 40)) });
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        cash += paisa(amount);
      } else if (roll < 0.65) {
        const id = pick(accounts);
        const balance = (await api().get(`/api/savings/accounts/${id}`).set("Cookie", admin.cookie))
          .body.account.balance as string;
        const amount = rupees(1, Math.max(2, Math.floor(Number(balance) / 3)));
        const res = await api()
          .post(`/api/savings/accounts/${id}/withdraw`)
          .set("Cookie", admin.cookie)
          .send({ amount });
        expect([201, 409]).toContain(res.status);
        if (res.status === 201) cash -= paisa(amount);
      } else {
        const id = pick(loans);
        const view = (await api().get(`/api/loans/${id}`).set("Cookie", admin.cookie)).body.loan;
        if (view.status !== "ACTIVE") continue;
        const amount = rupees(1, Math.max(2, Math.floor(Number(view.outstandingTotal) / 2)));
        const res = await api()
          .post(`/api/loans/${id}/payments`)
          .set("Cookie", collector.cookie)
          .send({ amount });
        expect([201, 409]).toContain(res.status);
        if (res.status === 201) cash += paisa(amount);
      }
    }

    // ---- the books must agree ----
    const trial = (await api().get("/api/reports/trial-balance").set("Cookie", admin.cookie)).body
      .report;
    expect(trial.balanced).toBe(true);
    expect(trial.totalDebit).toBe(trial.totalCredit);
    const ledger = (code: string) => {
      const row = trial.accounts.find((a: { code: string }) => a.code === code);
      return paisa(row.debitBalance) - paisa(row.creditBalance);
    };

    // Cash in the ledger = everything we tracked going in and out.
    expect(ledger("1010")).toBe(cash);

    // Savings: the ledger's liability = the sum of every account balance = the sum of its transactions.
    const accountRows = await prisma.savingsAccount.findMany({ include: { transactions: true } });
    const sumOfBalances = accountRows.reduce((sum, a) => sum + a.balance, 0n);
    expect(-ledger("2010")).toBe(sumOfBalances);
    for (const account of accountRows) {
      const fromTransactions = account.transactions.reduce(
        (sum, t) => sum + (t.type === "WITHDRAWAL" ? -t.amount : t.amount),
        0n,
      );
      expect(account.balance, `account ${account.accountNo}`).toBe(fromTransactions);
      expect(account.balance).toBeGreaterThanOrEqual(0n);
    }

    // Loans: the ledger asset = outstanding principal = what the schedules say is unpaid.
    const loanRows = await prisma.loan.findMany({
      include: { installments: true, payments: true },
    });
    expect(ledger("1100")).toBe(loanRows.reduce((sum, l) => sum + l.principalOutstanding, 0n));
    for (const loan of loanRows) {
      const principalPaid = loan.installments.reduce((s, i) => s + i.principalPaid, 0n);
      const interestPaid = loan.installments.reduce((s, i) => s + i.interestPaid, 0n);
      expect(loan.principalOutstanding, `loan ${loan.loanNo}`).toBe(loan.principal - principalPaid);
      expect(loan.payments.reduce((s, p) => s + p.amount, 0n)).toBe(principalPaid + interestPaid);
      expect(loan.payments.reduce((s, p) => s + p.interestPaid, 0n)).toBe(interestPaid);
    }
    expect(-ledger("4010")).toBe(
      loanRows.reduce((s, l) => s + l.installments.reduce((t, i) => t + i.interestPaid, 0n), 0n),
    );

    // Interest: expense = net credited + TDS withheld.
    const runs = await prisma.interestRun.findMany();
    expect(ledger("5010")).toBe(runs.reduce((s, r) => s + r.grossTotal, 0n));
    expect(-ledger("2030")).toBe(runs.reduce((s, r) => s + r.tdsTotal, 0n));
    expect(runs.every((r) => r.grossTotal === r.netTotal + r.tdsTotal)).toBe(true);

    // Whole-ledger check: assets = liabilities + equity + surplus.
    const s = trial.summary;
    expect(paisa(s.assets)).toBe(paisa(s.liabilities) + paisa(s.equity) + paisa(s.surplus));
  }, 180_000);
});
