import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../api/client";
import { TEST_PASSWORD, TEST_USER, mockApi } from "../test/mock-api";
import { renderApp } from "../test/render-app";

const EMPTY_PAGE = { items: [], total: 0, page: 1, pageSize: 20 };
const LISTS = {
  "GET /api/dashboard": {
    summary: {
      asOf: "2026-12-09",
      activeMembers: 0,
      savingsAccounts: 0,
      totalSavings: "0.00",
      activeLoans: 0,
      loansOutstanding: "0.00",
      overdueLoans: 0,
      overdueAmount: "0.00",
      todayDeposits: "0.00",
      todayRepayments: "0.00",
      recentEntries: [],
    },
  },
  "GET /api/members": EMPTY_PAGE,
  "GET /api/loans": EMPTY_PAGE,
  "GET /api/savings/accounts": EMPTY_PAGE,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

async function signIn(
  user: ReturnType<typeof userEvent.setup>,
  email: string = TEST_USER.email,
  password: string = TEST_PASSWORD,
) {
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("protected routes", () => {
  it("sends a signed-out visitor to the login page", async () => {
    mockApi();
    renderApp("/members");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main navigation" })).not.toBeInTheDocument();
  });

  it("shows a loading message while the session is being checked", () => {
    mockApi();
    renderApp("/members");

    expect(screen.getByRole("status")).toHaveTextContent("Checking your session...");
  });

  it("lets a signed-in user straight in and shows who they are", async () => {
    mockApi({ signedInAs: TEST_USER, routes: LISTS });
    renderApp("/members");

    expect(await screen.findByRole("heading", { name: "Members" })).toBeInTheDocument();
    expect(screen.getByText("Sita Sharma")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();
  });

  it("skips the login page for a signed-in user", async () => {
    mockApi({ signedInAs: TEST_USER, routes: LISTS });
    renderApp("/login");

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});

describe("signing in", () => {
  it("signs in and returns to the page that was originally requested", async () => {
    const api = mockApi({ routes: LISTS });
    const user = userEvent.setup();
    const { router } = renderApp("/loans");

    await screen.findByRole("heading", { name: "Sign in" });
    await signIn(user);

    expect(await screen.findByRole("heading", { name: "Loans" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/loans");
    expect(screen.getByText("Sita Sharma")).toBeInTheDocument();
    expect(api.requestsTo("/api/auth/login")[0]?.body).toEqual({
      email: TEST_USER.email,
      password: TEST_PASSWORD,
    });
  });

  it("lands on the dashboard when nothing was requested", async () => {
    mockApi({ routes: LISTS });
    const user = userEvent.setup();
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await signIn(user);

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("shows an error for a wrong password and keeps the form usable", async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await signIn(user, TEST_USER.email, "wrong-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("explains the rate limit", async () => {
    mockApi({ loginFailsWith: { status: 429, code: "TOO_MANY_ATTEMPTS" } });
    const user = userEvent.setup();
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await signIn(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it("explains a network failure", async () => {
    const user = userEvent.setup();
    mockApi({ offline: true });
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await signIn(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach the server");
  });

  it("validates the fields before calling the API", async () => {
    const api = mockApi();
    const user = userEvent.setup();
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "x");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(api.requestsTo("/api/auth/login")).toHaveLength(0);
  });

  it("does not follow a redirect to another site", async () => {
    mockApi();
    const user = userEvent.setup();
    const { router } = renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await act(async () => {
      await router.navigate("/login", { state: { from: "//evil.example/steal" }, replace: true });
    });
    await signIn(user);

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });
});

describe("signing out and expired sessions", () => {
  it("signs out, calls the API and does not remember the last page", async () => {
    const api = mockApi({ signedInAs: TEST_USER, routes: LISTS });
    const user = userEvent.setup();
    const { router } = renderApp("/savings");

    await screen.findByRole("heading", { name: "Savings" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(api.requestsTo("/api/auth/logout")).toHaveLength(1);
    expect(router.state.location.state).toEqual({ from: undefined });

    await signIn(user);
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });

  it("returns to the login page with a notice when the server ends the session", async () => {
    const api = mockApi({ signedInAs: TEST_USER, routes: LISTS });
    renderApp("/members");
    await screen.findByRole("heading", { name: "Members" });

    api.endSession();
    await act(async () => {
      await apiFetch("/api/auth/me").catch(() => {});
    });

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your session has ended");
  });
});

describe("Nepali", () => {
  it("translates the login page, its errors and the signed-in user's role", async () => {
    mockApi();
    const user = userEvent.setup();
    renderApp("/login");

    await screen.findByRole("heading", { name: "Sign in" });
    await user.click(screen.getByRole("button", { name: "नेपाली" }));

    expect(screen.getByRole("heading", { name: "लगइन" })).toBeInTheDocument();
    expect(screen.getByLabelText("इमेल")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "लगइन" }));
    expect(await screen.findByText("इमेल ठेगाना राख्नुहोस्।")).toBeInTheDocument();

    await user.type(screen.getByLabelText("इमेल"), TEST_USER.email);
    await user.type(screen.getByLabelText("पासवर्ड"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "लगइन" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("इमेल वा पासवर्ड मिलेन।");

    await user.clear(screen.getByLabelText("पासवर्ड"));
    await user.type(screen.getByLabelText("पासवर्ड"), TEST_PASSWORD);
    await user.click(screen.getByRole("button", { name: "लगइन" }));

    expect(await screen.findByText("प्रशासक")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "लगआउट" })).toBeInTheDocument();
  });
});
