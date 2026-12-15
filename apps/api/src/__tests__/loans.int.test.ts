import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma";
import {
  api,
  createMember,
  createUser,
  daysAgo,
  hasDatabase,
  resetDatabase,
  seedCash,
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

describe.skipIf(!hasDatabase)("loans API", () => {
  let admin: TestUser;
  let collector: TestUser;
  let memberId: string;

  const post = (path: string, user: TestUser, body?: unknown) =>
    api()
      .post(path)
      .set("Cookie", user.cookie)
      .send((body ?? {}) as object);
  const get = (path: string, user: TestUser) => api().get(path).set("Cookie", user.cookie);

  const terms = (overrides: Record<string, unknown> = {}) => ({
    principal: "120000",
    interestRate: "12",
    termMonths: 12,
    method: "FLAT",
    ...overrides,
  });

  async function newLoan(overrides: Record<string, unknown> = {}) {
    const res = await post("/api/loans", admin, {
      memberId,
      ...terms({ disbursedOn: daysAgo(100) }),
      purpose: "Shop",
      ...overrides,
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.loan as { id: string; loanNo: number };
  }
  const detail = async (id: string) => (await get(`/api/loans/${id}`, admin)).body.loan;

  beforeEach(async () => {
    await resetDatabase();
    admin = await createUser("ADMIN");
    collector = await createUser("COLLECTOR");
    memberId = (await createMember(admin)).id;
    await seedCash(admin);
  });
  afterAll(() => prisma.$disconnect());

  describe("preview", () => {
    it("shows the whole schedule before anything is saved", async () => {
      const res = await post("/api/loans/preview", admin, terms());

      expect(res.status).toBe(200);
      expect(res.body.preview).toMatchObject({
        totalPrincipal: "120000.00",
        totalInterest: "14400.00",
        totalPayable: "134400.00",
      });
      expect(res.body.preview.installments).toHaveLength(12);
      expect(res.body.preview.installments[0]).toMatchObject({
        number: 1,
        principalDue: "10000.00",
        interestDue: "1200.00",
        totalDue: "11200.00",
      });
      expect(await prisma.loan.count()).toBe(0);
    });

    it("matches the standard EMI for a declining-balance loan", async () => {
      const res = await post(
        "/api/loans/preview",
        admin,
        terms({ principal: "100000", method: "DECLINING" }),
      );
      expect(res.body.preview.installments[0].totalDue).toBe("8884.88");
      expect(res.body.preview.installments[0].interestDue).toBe("1000.00");
    });

    it("rejects unusable terms", async () => {
      expect((await post("/api/loans/preview", admin, terms({ termMonths: 0 }))).status).toBe(400);
      expect((await post("/api/loans/preview", admin, terms({ termMonths: 121 }))).status).toBe(
        400,
      );
      expect((await post("/api/loans/preview", admin, terms({ principal: 5000 }))).status).toBe(
        400,
      );
      expect((await post("/api/loans/preview", admin, terms({ method: "WEIRD" }))).status).toBe(
        400,
      );
      expect((await post("/api/loans/preview", admin, terms({ interestRate: "150" }))).status).toBe(
        400,
      );
      expect(
        (await post("/api/loans/preview", admin, terms({ principal: "99999999999.99" }))).status,
      ).toBe(400);
    });

    it("explains when the term runs past the supported calendar", async () => {
      const res = await post("/api/loans/preview", admin, terms({ termMonths: 120 }));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("LOAN_TERM_OUT_OF_RANGE");
    });
  });

  describe("disbursement", () => {
    it("records the loan, its schedule and a balanced journal entry", async () => {
      const loan = await newLoan();
      const view = await detail(loan.id);

      expect(view).toMatchObject({
        loanNo: 1,
        status: "ACTIVE",
        principal: "120000.00",
        principalOutstanding: "120000.00",
        interestRate: "12.00",
        method: "FLAT",
        totalInterest: "14400.00",
        totalPayable: "134400.00",
        outstandingTotal: "134400.00",
      });
      expect(view.installments).toHaveLength(12);

      const entry = await prisma.journalEntry.findFirstOrThrow({ where: { source: "LOAN" } });
      expect(await journalLines(entry.entryNo)).toEqual([
        { code: "1010", debit: 0n, credit: 12_000_000n },
        { code: "1100", debit: 12_000_000n, credit: 0n },
      ]);
    });

    it("flags the installments that are already past due", async () => {
      const view = await detail((await newLoan()).id);

      expect(view.overdueCount).toBe(3);
      expect(view.overdueAmount).toBe("33600.00");
      expect(view.daysOverdue).toBeGreaterThan(60);
      expect(view.installments.map((i: { status: string }) => i.status).slice(0, 4)).toEqual([
        "OVERDUE",
        "OVERDUE",
        "OVERDUE",
        "UPCOMING",
      ]);
      expect(view.nextDue.number).toBe(4);
    });

    it("is for managers, active members and sensible dates only", async () => {
      expect((await post("/api/loans", collector, { memberId, ...terms() })).status).toBe(403);
      expect(
        (
          await post("/api/loans", admin, {
            memberId: "3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b",
            ...terms(),
          })
        ).status,
      ).toBe(404);
      expect(
        (await post("/api/loans", admin, { memberId, ...terms({ disbursedOn: daysAgo(-2) }) }))
          .status,
      ).toBe(400);

      const idle = await createMember(admin);
      await post(`/api/members/${idle.id}/status`, admin, { status: "INACTIVE" });
      expect((await post("/api/loans", admin, { memberId: idle.id, ...terms() })).status).toBe(409);
    });

    it("shows up on the member's profile", async () => {
      await newLoan();
      const res = await get(`/api/members/${memberId}`, admin);
      expect(res.body.member.loans).toEqual([
        expect.objectContaining({ loanNo: 1, principalOutstanding: "120000.00" }),
      ]);
    });
  });

  describe("repayment", () => {
    it("pays interest first, then principal, on the oldest installment", async () => {
      const loan = await newLoan();
      const res = await post(`/api/loans/${loan.id}/payments`, collector, { amount: "11200" });

      expect(res.status).toBe(201);
      expect(res.body.payment).toMatchObject({
        amount: "11200.00",
        interestPaid: "1200.00",
        principalPaid: "10000.00",
        principalOutstanding: "110000.00",
        status: "ACTIVE",
      });
      expect(await journalLines(res.body.payment.journalEntryNo)).toEqual([
        { code: "1010", debit: 1_120_000n, credit: 0n },
        { code: "1100", debit: 0n, credit: 1_000_000n },
        { code: "4010", debit: 0n, credit: 120_000n },
      ]);

      const view = await detail(loan.id);
      expect(view.installments[0].status).toBe("PAID");
      expect(view.overdueCount).toBe(2);
      expect(view.overdueAmount).toBe("22400.00");
      expect(view.payments).toHaveLength(1);
    });

    it("applies small payments to interest before principal", async () => {
      const loan = await newLoan();

      const first = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "500" });
      expect(first.body.payment).toMatchObject({ interestPaid: "500.00", principalPaid: "0.00" });

      const second = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "700" });
      expect(second.body.payment).toMatchObject({ interestPaid: "700.00", principalPaid: "0.00" });

      // 10,500 clears the rest of installment 1 (10,000 principal), then 500 of installment 2's interest.
      const third = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "10500" });
      expect(third.body.payment).toMatchObject({
        interestPaid: "500.00",
        principalPaid: "10000.00",
      });

      const view = await detail(loan.id);
      expect(view.installments[0]).toMatchObject({ status: "PAID" });
      expect(view.installments[1]).toMatchObject({
        interestPaid: "500.00",
        principalPaid: "0.00",
        balance: "10700.00",
      });
    });

    it("spreads a large payment across several installments", async () => {
      const loan = await newLoan();
      const res = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "33600" });

      expect(res.body.payment).toMatchObject({
        interestPaid: "3600.00",
        principalPaid: "30000.00",
        principalOutstanding: "90000.00",
      });
      const view = await detail(loan.id);
      expect(
        view.installments.slice(0, 3).every((i: { status: string }) => i.status === "PAID"),
      ).toBe(true);
      expect(view.overdueCount).toBe(0);
    });

    it("closes the loan when it is paid off, and refuses further payments", async () => {
      const loan = await newLoan();

      const tooMuch = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "134400.01" });
      expect(tooMuch.status).toBe(409);
      expect(tooMuch.body.error.code).toBe("AMOUNT_EXCEEDS_OUTSTANDING");
      expect(tooMuch.body.error.details).toEqual({ outstanding: "134400.00" });

      const final = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "134400" });
      expect(final.status).toBe(201);
      expect(final.body.payment).toMatchObject({
        status: "CLOSED",
        principalOutstanding: "0.00",
        interestPaid: "14400.00",
        principalPaid: "120000.00",
      });

      const view = await detail(loan.id);
      expect(view.status).toBe("CLOSED");
      expect(view.closedOn).toBe(daysAgo(0));
      expect(view.nextDue).toBeNull();

      const again = await post(`/api/loans/${loan.id}/payments`, admin, { amount: "1" });
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe("LOAN_CLOSED");

      const closed = await get("/api/loans?status=CLOSED", admin);
      expect(closed.body.items).toHaveLength(1);
      const active = await get("/api/loans?status=ACTIVE", admin);
      expect(active.body.items).toHaveLength(0);
    });

    it("rejects bad dates and amounts", async () => {
      const loan = await newLoan();
      expect(
        (await post(`/api/loans/${loan.id}/payments`, admin, { amount: "100", date: daysAgo(-1) }))
          .status,
      ).toBe(400);
      expect(
        (await post(`/api/loans/${loan.id}/payments`, admin, { amount: "100", date: daysAgo(150) }))
          .status,
      ).toBe(400);
      expect((await post(`/api/loans/${loan.id}/payments`, admin, { amount: "0" })).status).toBe(
        400,
      );
      expect((await post(`/api/loans/${loan.id}/payments`, admin, { amount: 100 })).status).toBe(
        400,
      );
    });

    it("never over-applies when payments arrive at the same moment", async () => {
      const loan = await newLoan();
      const results = await Promise.all(
        Array.from({ length: 3 }, () =>
          post(`/api/loans/${loan.id}/payments`, admin, { amount: "50000" }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 201, 409]);

      const view = await detail(loan.id);
      expect(view.outstandingTotal).toBe("34400.00"); // 134,400 - 2 x 50,000

      const installments = await prisma.loanInstallment.findMany({ where: { loanId: loan.id } });
      const paid = installments.reduce((sum, i) => sum + i.principalPaid + i.interestPaid, 0n);
      expect(paid).toBe(10_000_000n);
    });
  });

  describe("lists and reports", () => {
    it("lists loans with overdue figures and filters by member and search", async () => {
      await newLoan();
      const other = await createMember(admin, { fullName: "Hari Prasad" });
      await post("/api/loans", admin, {
        memberId: other.id,
        ...terms({ disbursedOn: daysAgo(5) }),
      });

      const all = await get("/api/loans", collector);
      expect(all.body.total).toBe(2);
      expect(all.body.items[0].loanNo).toBe(2);
      expect(all.body.items[1]).toMatchObject({ overdueAmount: "33600.00" });

      expect((await get(`/api/loans?memberId=${other.id}`, admin)).body.items).toHaveLength(1);
      expect((await get("/api/loans?search=hari", admin)).body.items).toHaveLength(1);
    });

    it("builds an aging report with the oldest debts first", async () => {
      const veryLate = await newLoan({ disbursedOn: daysAgo(200) });
      const late = await newLoan({ disbursedOn: daysAgo(100) });
      const paidUp = await newLoan({ disbursedOn: daysAgo(100) });
      await post(`/api/loans/${paidUp.id}/payments`, admin, { amount: "134400" });
      await newLoan({ disbursedOn: daysAgo(5) });

      const res = await get("/api/reports/loan-aging", admin);

      expect(res.status).toBe(200);
      const report = res.body.report;
      expect(report.items.map((i: { loanId: string }) => i.loanId)).toEqual([veryLate.id, late.id]);
      expect(report.items[0]).toMatchObject({
        overdueAmount: "67200.00",
        overdueInstallments: 6,
        bucket: "90+",
      });
      expect(report.items[1]).toMatchObject({
        overdueAmount: "33600.00",
        overdueInstallments: 3,
        bucket: "61-90",
      });
      expect(report.totalOverdue).toBe("100800.00");
      expect(report.buckets).toEqual([
        { bucket: "1-30", loans: 0, amount: "0.00" },
        { bucket: "31-60", loans: 0, amount: "0.00" },
        { bucket: "61-90", loans: 1, amount: "33600.00" },
        { bucket: "90+", loans: 1, amount: "67200.00" },
      ]);
    });
  });
});
