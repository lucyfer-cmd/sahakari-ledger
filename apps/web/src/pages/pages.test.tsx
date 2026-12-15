import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACCOUNTANT,
  COLLECTOR,
  DASHBOARD,
  EMPTY_PAGE,
  LOAN_PREVIEW,
  MEMBER_DETAIL,
  MEMBER_ITEM,
  SAVINGS_ACCOUNT,
} from "../test/fixtures";
import { TEST_USER, mockApi, respond } from "../test/mock-api";
import { renderApp } from "../test/render-app";

afterEach(() => {
  vi.unstubAllGlobals();
});

const bodyOf = (api: ReturnType<typeof mockApi>, method: string, url: string) =>
  api.requests.filter((r) => r.method === method && r.url === url).at(-1)?.body as
    Record<string, unknown> | undefined;

describe("dashboard", () => {
  it("shows the headline numbers in lakh/crore style and recent entries", async () => {
    mockApi({ signedInAs: TEST_USER, routes: { "GET /api/dashboard": DASHBOARD } });
    renderApp("/");

    expect(await screen.findByText("Rs. 6,41,908.06")).toBeInTheDocument();
    expect(screen.getByText("Rs. 7,08,527.93")).toBeInTheDocument();
    expect(screen.getByText("Rs. 51,200.00")).toBeInTheDocument();
    expect(screen.getByText("2 loans overdue")).toBeInTheDocument();
    expect(screen.getByText("Loan repayment L-0003")).toBeInTheDocument();
    expect(screen.getByText("2083-08-23")).toBeInTheDocument(); // the entry date, in BS
  });

  it("switches amounts, numbers and dates to Nepali", async () => {
    mockApi({ signedInAs: TEST_USER, routes: { "GET /api/dashboard": DASHBOARD } });
    const user = userEvent.setup();
    renderApp("/");

    await screen.findByText("Rs. 6,41,908.06");
    await user.click(screen.getByRole("button", { name: "नेपाली" }));

    expect(screen.getByText("रू ६,४१,९०८.०६")).toBeInTheDocument();
    expect(screen.getByText("२ ऋण म्याद नाघेको")).toBeInTheDocument();
    expect(screen.getByText("२०८३-०८-२३")).toBeInTheDocument();
  });
});

describe("members", () => {
  it("lists members and searches on the server", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: { "GET /api/members": { items: [MEMBER_ITEM], total: 1, page: 1, pageSize: 20 } },
    });
    const user = userEvent.setup();
    renderApp("/members");

    expect(await screen.findByRole("link", { name: "Sita Kumari Sharma" })).toBeInTheDocument();
    expect(screen.getByText("M-0007")).toBeInTheDocument();
    expect(screen.getByText("Rs. 6,41,908.06")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Search"), "sita");
    await waitFor(() => expect(api.requests.some((r) => r.url.includes("search=sita"))).toBe(true));
  });

  it("registers a member, converting Bikram Sambat dates to Gregorian for the API", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        "POST /api/members": respond(201, { member: { id: "m1" } }),
        "GET /api/members/m1": { member: MEMBER_DETAIL },
        "GET /api/members": EMPTY_PAGE,
      },
    });
    const user = userEvent.setup();
    renderApp("/members/new");

    await user.type(await screen.findByLabelText("Full name (English)"), "Sita Kumari Sharma");
    await user.type(screen.getByLabelText("Date of birth (BS)"), "2047-02-01");
    await user.type(screen.getByLabelText("Phone"), "9800000101");
    await user.type(screen.getByLabelText("Address"), "Biratnagar-5, Morang");
    await user.type(screen.getByLabelText("Citizenship no."), "25-01-75-10001");
    await user.type(screen.getByLabelText("Nominee's name"), "Ram Sharma");
    await user.type(screen.getByLabelText("Relationship"), "Spouse");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(bodyOf(api, "POST", "/api/members")).toBeDefined());
    const body = bodyOf(api, "POST", "/api/members") as Record<string, unknown>;
    expect(body.dateOfBirth).toBe("1990-05-15"); // BS 2047-02-01 (Jestha 1)
    expect(body.fullName).toBe("Sita Kumari Sharma");
    expect(body.nominees).toEqual([{ fullName: "Ram Sharma", relation: "Spouse", phone: "" }]);
    expect(await screen.findByText("25-01-75-10001")).toBeInTheDocument(); // landed on the profile
  });

  it("explains what is wrong before sending anything", async () => {
    const api = mockApi({ signedInAs: TEST_USER, routes: { "GET /api/members": EMPTY_PAGE } });
    const user = userEvent.setup();
    renderApp("/members/new");

    await user.click(await screen.findByRole("button", { name: "Save" }));

    expect((await screen.findAllByText("This cannot be empty.")).length).toBeGreaterThan(1);
    expect(screen.getByLabelText("Phone")).toHaveAttribute("aria-invalid", "true");
    expect(api.requests.some((r) => r.method === "POST" && r.url === "/api/members")).toBe(false);
  });

  it("shows a duplicate citizenship number as a clear message", async () => {
    mockApi({
      signedInAs: TEST_USER,
      routes: {
        "POST /api/members": respond(409, { error: { code: "DUPLICATE_MEMBER", message: "dup" } }),
        "GET /api/members": EMPTY_PAGE,
      },
    });
    const user = userEvent.setup();
    renderApp("/members/new");

    await user.type(await screen.findByLabelText("Full name (English)"), "Sita Sharma");
    await user.type(screen.getByLabelText("Date of birth (BS)"), "2047-02-01");
    await user.type(screen.getByLabelText("Phone"), "9800000101");
    await user.type(screen.getByLabelText("Address"), "Biratnagar-5");
    await user.type(screen.getByLabelText("Citizenship no."), "25-01-75-10001");
    await user.clear(screen.getByLabelText("Nominee's name"));
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A member with this citizenship number already exists.",
    );
  });
});

describe("savings", () => {
  const routes = { "GET /api/savings/accounts/a1": { account: SAVINGS_ACCOUNT } };

  it("shows the statement newest first with a running balance", async () => {
    mockApi({ signedInAs: TEST_USER, routes });
    renderApp("/savings/a1");

    expect(await screen.findByText("Savings account S-0003")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0] as HTMLElement).getByText("Withdrawal")).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText("Rs. 2,500.50")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("Deposit")).toBeInTheDocument();
  });

  it("validates the amount, then deposits with the typed date converted", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        ...routes,
        "POST /api/savings/accounts/a1/deposit": respond(201, { transaction: {} }),
      },
    });
    const user = userEvent.setup();
    renderApp("/savings/a1");

    const form = within(
      (await screen.findByRole("heading", { name: "Deposit" })).closest("section") as HTMLElement,
    );
    await user.click(form.getByRole("button", { name: "Deposit" }));
    expect(
      await form.findByText("Enter a valid amount, like 1500 or 1500.50."),
    ).toBeInTheDocument();
    expect(bodyOf(api, "POST", "/api/savings/accounts/a1/deposit")).toBeUndefined();

    await user.type(form.getByLabelText("Amount"), "1500.50");
    await user.clear(form.getByLabelText("Date (BS)"));
    await user.type(form.getByLabelText("Date (BS)"), "2083-08-23");
    await user.click(form.getByRole("button", { name: "Deposit" }));

    await waitFor(() =>
      expect(bodyOf(api, "POST", "/api/savings/accounts/a1/deposit")).toEqual({
        amount: "1500.50",
        date: "2026-12-09",
      }),
    );
    expect(await form.findByText("Saved.")).toBeInTheDocument();
  });

  it("explains an overdraft with the balance, in English and in Nepali", async () => {
    mockApi({
      signedInAs: TEST_USER,
      routes: {
        ...routes,
        "POST /api/savings/accounts/a1/withdraw": respond(409, {
          error: { code: "INSUFFICIENT_FUNDS", message: "x", details: { balance: "2500.50" } },
        }),
      },
    });
    const user = userEvent.setup();
    renderApp("/savings/a1");

    const form = within(
      (await screen.findByRole("heading", { name: "Withdraw" })).closest("section") as HTMLElement,
    );
    await user.type(form.getByLabelText("Amount"), "9000");
    await user.click(form.getByRole("button", { name: "Withdraw" }));
    expect(await form.findByRole("alert")).toHaveTextContent(
      "The balance is not enough. Current balance: Rs. 2,500.50.",
    );

    await user.click(screen.getByRole("button", { name: "नेपाली" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "मौज्दात पुग्दैन। अहिलेको मौज्दात रू २,५००.५०।",
    );
  });
});

describe("loans", () => {
  it("previews the schedule as the terms are typed, then disburses", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        "POST /api/loans/preview": LOAN_PREVIEW,
        "POST /api/loans": respond(201, { loan: { id: "l1" } }),
        "GET /api/members": { items: [MEMBER_ITEM], total: 1, page: 1, pageSize: 20 },
        "GET /api/loans/l1": respond(404, { error: { code: "NOT_FOUND", message: "x" } }),
      },
    });
    const user = userEvent.setup();
    renderApp("/loans/new");

    await user.selectOptions(
      await screen.findByLabelText("Member"),
      await screen.findByRole("option", { name: /Sita Kumari Sharma/ }),
    );
    await user.type(screen.getByLabelText("Loan amount"), "120000");
    await user.selectOptions(screen.getByLabelText("Interest method"), "FLAT");

    expect(await screen.findByText("Rs. 1,34,400.00")).toBeInTheDocument(); // total payable
    expect(screen.getByText("Rs. 14,400.00")).toBeInTheDocument();
    const previewBody = bodyOf(api, "POST", "/api/loans/preview") as Record<string, unknown>;
    expect(previewBody).toMatchObject({
      principal: "120000",
      interestRate: "12",
      termMonths: 12,
      method: "FLAT",
    });

    await user.click(screen.getByRole("button", { name: "Disburse loan" }));
    await waitFor(() => expect(bodyOf(api, "POST", "/api/loans")).toBeDefined());
    expect(bodyOf(api, "POST", "/api/loans")).toMatchObject({
      memberId: "m1",
      principal: "120000",
      method: "FLAT",
    });
  });

  it("asks for a member before disbursing", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: { "GET /api/members": EMPTY_PAGE, "POST /api/loans/preview": LOAN_PREVIEW },
    });
    const user = userEvent.setup();
    renderApp("/loans/new");

    await user.type(await screen.findByLabelText("Loan amount"), "5000");
    await user.click(screen.getByRole("button", { name: "Disburse loan" }));

    expect(await screen.findByText("Choose a member.")).toBeInTheDocument();
    expect(api.requests.some((r) => r.method === "POST" && r.url === "/api/loans")).toBe(false);
  });
});

describe("interest", () => {
  const result = {
    from: "2026-11-01",
    to: "2026-11-30",
    tdsRate: "5.00",
    accountsCount: 1,
    grossTotal: "493.15",
    tdsTotal: "24.66",
    netTotal: "468.49",
    posted: false,
    items: [
      {
        accountId: "a1",
        accountNo: 3,
        memberNo: 7,
        memberName: "Sita Kumari Sharma",
        memberNameNe: null,
        interestRate: "6.00",
        gross: "493.15",
        tds: "24.66",
        net: "468.49",
      },
    ],
  };

  it("previews first and only posts after a confirmation", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/savings/interest/runs": { runs: [] },
        "POST /api/savings/interest/preview": { result },
        "POST /api/savings/interest/post": respond(201, {
          result: { ...result, posted: true, journalEntryNo: 146 },
        }),
      },
    });
    const user = userEvent.setup();
    renderApp("/savings/interest");

    await user.click(await screen.findByRole("button", { name: "Preview" }));
    expect(await screen.findByText("Rs. 493.15")).toBeInTheDocument();
    expect(screen.getByText("Rs. 24.66")).toBeInTheDocument();
    expect(api.requests.some((r) => r.url === "/api/savings/interest/post")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Post interest to accounts" }));
    expect(screen.getByText(/cannot be undone/)).toBeInTheDocument();
    expect(api.requests.some((r) => r.url === "/api/savings/interest/post")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Yes, post it" }));
    expect(await screen.findByText(/Interest posted to 1 accounts \(J-0146\)/)).toBeInTheDocument();
  });

  it("shows a period that was already posted as a clear message", async () => {
    mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/savings/interest/runs": { runs: [] },
        "POST /api/savings/interest/preview": respond(409, {
          error: { code: "INTEREST_ALREADY_POSTED", message: "x" },
        }),
      },
    });
    const user = userEvent.setup();
    renderApp("/savings/interest");

    await user.click(await screen.findByRole("button", { name: "Preview" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Interest has already been posted for this period.",
    );
  });
});

describe("ledger", () => {
  it("only lets a journal entry be saved when it balances", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/ledger/accounts": {
          accounts: [
            {
              id: "1",
              code: "5020",
              name: "Operating Expenses",
              nameNe: "सञ्चालन खर्च",
              type: "EXPENSE",
            },
            { id: "2", code: "1010", name: "Cash in Hand", nameNe: "नगद मौज्दात", type: "ASSET" },
          ],
        },
        "POST /api/ledger/journal": respond(201, { entry: { id: "j", entryNo: 1 } }),
        "GET /api/ledger/journal": EMPTY_PAGE,
      },
    });
    const user = userEvent.setup();
    renderApp("/ledger/new");

    const save = await screen.findByRole("button", { name: "Save entry" });
    await user.type(screen.getByLabelText("Description"), "Office rent");
    await user.selectOptions(
      screen.getByLabelText("Account", { selector: "#line-0-account" }),
      "5020",
    );
    await user.type(screen.getByLabelText("Debit", { selector: "#line-0-debit" }), "15000");
    await user.selectOptions(
      screen.getByLabelText("Account", { selector: "#line-1-account" }),
      "1010",
    );
    await user.type(screen.getByLabelText("Credit", { selector: "#line-1-credit" }), "14999.99");

    expect(save).toBeDisabled();
    expect(screen.getByText(/Difference:/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Credit", { selector: "#line-1-credit" }));
    await user.type(screen.getByLabelText("Credit", { selector: "#line-1-credit" }), "15000");
    expect(screen.getByText("Balanced")).toBeInTheDocument();
    expect(save).toBeEnabled();

    await user.click(save);
    await waitFor(() => expect(bodyOf(api, "POST", "/api/ledger/journal")).toBeDefined());
    expect(bodyOf(api, "POST", "/api/ledger/journal")).toMatchObject({
      description: "Office rent",
      lines: [
        { account: "5020", debit: "15000" },
        { account: "1010", credit: "15000" },
      ],
    });
  });
});

describe("reports", () => {
  it("shows the trial balance with totals and the balanced badge", async () => {
    mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/reports/trial-balance": {
          report: {
            asOf: "2026-12-09",
            totalDebit: "1000.00",
            totalCredit: "1000.00",
            balanced: true,
            summary: {
              assets: "1000.00",
              liabilities: "400.00",
              equity: "600.00",
              income: "0.00",
              expenses: "0.00",
              surplus: "0.00",
            },
            accounts: [
              {
                code: "1010",
                name: "Cash in Hand",
                nameNe: "नगद मौज्दात",
                type: "ASSET",
                debitBalance: "1000.00",
                creditBalance: "0.00",
              },
              {
                code: "2010",
                name: "Member Savings Deposits",
                nameNe: "सदस्य बचत निक्षेप",
                type: "LIABILITY",
                debitBalance: "0.00",
                creditBalance: "400.00",
              },
              {
                code: "3010",
                name: "Share Capital",
                nameNe: "शेयर पुँजी",
                type: "EQUITY",
                debitBalance: "0.00",
                creditBalance: "600.00",
              },
            ],
          },
        },
      },
    });
    renderApp("/reports");

    expect(await screen.findByText("Cash in Hand")).toBeInTheDocument();
    expect(screen.getByText("Balanced: total debit equals total credit")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Trial balance" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

describe("permissions in the interface", () => {
  it("shows a collector only what a collector may use", async () => {
    mockApi({ signedInAs: COLLECTOR, routes: { "GET /api/dashboard": DASHBOARD } });
    renderApp("/");

    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Savings" })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Ledger" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New loan" })).not.toBeInTheDocument();
  });

  it("explains instead of showing a manager page to a collector", async () => {
    mockApi({ signedInAs: COLLECTOR });
    renderApp("/reports");

    expect(await screen.findByRole("heading", { name: "No access" })).toBeInTheDocument();
    expect(
      screen.getByText("This page is for administrators and accountants only."),
    ).toBeInTheDocument();
  });

  it("hides the withdraw form from collectors", async () => {
    mockApi({
      signedInAs: COLLECTOR,
      routes: { "GET /api/savings/accounts/a1": { account: SAVINGS_ACCOUNT } },
    });
    renderApp("/savings/a1");

    expect(await screen.findByRole("heading", { name: "Deposit" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Withdraw" })).not.toBeInTheDocument();
  });

  it("gives accountants the manager screens", async () => {
    mockApi({ signedInAs: ACCOUNTANT, routes: { "GET /api/dashboard": DASHBOARD } });
    renderApp("/");
    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Reports" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Ledger" })).toBeInTheDocument();
  });
});
