import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANGUAGE_STORAGE_KEY } from "./i18n";
import { routes } from "./router";

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("navigation", () => {
  it("shows the dashboard at / and marks its link as current", async () => {
    renderAt("/");

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(nav).getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByText("API online")).toBeInTheDocument();
  });

  it("moves between sections", async () => {
    const user = userEvent.setup();
    renderAt("/");

    await user.click(screen.getByRole("link", { name: "Members" }));
    expect(screen.getByRole("heading", { name: "Members" })).toBeInTheDocument();
    expect(screen.getByText("This section is coming soon.")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Loans" }));
    expect(screen.getByRole("heading", { name: "Loans" })).toBeInTheDocument();
  });

  it("shows a not-found page inside the layout and links back", async () => {
    const user = userEvent.setup();
    renderAt("/does-not-exist");

    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Back to dashboard" }));
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});

describe("language toggle", () => {
  it("switches the interface to Nepali, remembers it and updates the page language", async () => {
    const user = userEvent.setup();
    renderAt("/members");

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
    const user = userEvent.setup();
    renderAt("/");

    await user.click(screen.getByRole("button", { name: "नेपाली" }));
    await user.click(screen.getByRole("button", { name: "English" }));

    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
  });
});
