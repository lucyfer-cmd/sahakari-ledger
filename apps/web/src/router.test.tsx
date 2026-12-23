import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LANGUAGE_STORAGE_KEY } from "./i18n";
import { TEST_USER, mockApi } from "./test/mock-api";

const EMPTY_PAGE = { items: [], total: 0, page: 1, pageSize: 20 };
const EMPTY_ROUTES = {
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
import { renderApp } from "./test/render-app";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("navigation (signed in)", () => {
  it("shows the dashboard at / and marks its link as current", async () => {
    mockApi({ signedInAs: TEST_USER, routes: EMPTY_ROUTES });
    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("moves between sections", async () => {
    mockApi({ signedInAs: TEST_USER, routes: EMPTY_ROUTES });
    const user = userEvent.setup();
    renderApp("/");

    await screen.findByRole("heading", { name: "Dashboard" });
    await user.click(screen.getByRole("link", { name: "Members" }));
    expect(screen.getByRole("heading", { name: "Members" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Loans" }));
    expect(screen.getByRole("heading", { name: "Loans" })).toBeInTheDocument();
  });

  it("shows a not-found page inside the layout and links back", async () => {
    mockApi({ signedInAs: TEST_USER, routes: EMPTY_ROUTES });
    const user = userEvent.setup();
    renderApp("/does-not-exist");

    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Back to dashboard" }));
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});

describe("language toggle", () => {
  it("switches the interface to Nepali, remembers it and updates the page language", async () => {
    mockApi({ signedInAs: TEST_USER, routes: EMPTY_ROUTES });
    const user = userEvent.setup();
    renderApp("/members");

    await screen.findByRole("heading", { name: "Members" });
    const english = screen.getByRole("button", { name: "English" });
    const nepali = screen.getByRole("button", { name: "नेपाली" });
    expect(english).toHaveAttribute("aria-pressed", "true");
    expect(nepali).toHaveAttribute("aria-pressed", "false");

    await user.click(nepali);

    expect(screen.getByRole("heading", { name: "सदस्यहरू" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "मुख्य नेभिगेसन" })).toBeInTheDocument();
    expect(screen.getByText("सहकारी खाता")).toBeInTheDocument();
    expect(nepali).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.lang).toBe("ne");
    expect(document.title).toBe("सहकारी खाता");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("ne");
  });

  it("switches back to English", async () => {
    mockApi({ signedInAs: TEST_USER, routes: EMPTY_ROUTES });
    const user = userEvent.setup();
    renderApp("/");

    await screen.findByRole("heading", { name: "Dashboard" });
    await user.click(screen.getByRole("button", { name: "नेपाली" }));
    await user.click(screen.getByRole("button", { name: "English" }));

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
  });
});

describe("role-gated navigation and screens", () => {
  it("hides Ledger and Reports from collectors and blocks direct access to manager pages", async () => {
    mockApi({
      signedInAs: { ...TEST_USER, role: "COLLECTOR", fullName: "Hari Collector" },
      routes: EMPTY_ROUTES,
    });
    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Members" })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Ledger" })).not.toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
  });

  it("explains restricted access when a collector visits /ledger directly", async () => {
    mockApi({
      signedInAs: { ...TEST_USER, role: "COLLECTOR" },
      routes: EMPTY_ROUTES,
    });
    renderApp("/ledger");

    expect(await screen.findByRole("heading", { name: "No access" })).toBeInTheDocument();
    expect(
      screen.getByText("This page is for administrators and accountants only."),
    ).toBeInTheDocument();
  });

  it("explains staff-only access when a member account signs in", async () => {
    mockApi({
      signedInAs: { ...TEST_USER, role: "MEMBER" },
      routes: EMPTY_ROUTES,
    });
    renderApp("/");

    expect(await screen.findByRole("heading", { name: "No access" })).toBeInTheDocument();
    expect(screen.getByText("This system is for cooperative staff only.")).toBeInTheDocument();
  });
});
