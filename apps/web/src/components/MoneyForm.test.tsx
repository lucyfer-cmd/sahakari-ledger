import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoneyForm } from "./MoneyForm";

function renderForm(props?: {
  suggestion?: { label: string; amount: string };
  withNote?: boolean;
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MoneyForm
        title="Record deposit"
        submitLabel="Deposit"
        path="/api/savings/accounts/acc-1/deposit"
        refresh={[["savings"]]}
        withNote={props?.withNote}
        suggestion={props?.suggestion}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MoneyForm", () => {
  it("flags invalid amounts before making any network request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText("Amount"), "0");
    await user.click(screen.getByRole("button", { name: "Deposit" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Amount")).toHaveAttribute("aria-invalid", "true");
  });

  it("normalizes Nepali digits and submits ASCII decimal amounts", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderForm({ withNote: true });

    await user.type(screen.getByLabelText("Amount"), "१५००.५०");
    await user.type(screen.getByLabelText("Note"), "  Monthly saving  ");
    await user.click(screen.getByRole("button", { name: "Deposit" }));

    expect(await screen.findByRole("status")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({
      amount: "1500.50",
      note: "Monthly saving",
    });
  });

  it("fills the amount when a suggestion shortcut is clicked", async () => {
    const user = userEvent.setup();
    renderForm({ suggestion: { label: "Next due: Rs. 2,500.00", amount: "2500.00" } });

    await user.click(screen.getByRole("button", { name: "Next due: Rs. 2,500.00" }));
    expect(screen.getByLabelText("Amount")).toHaveValue("2500.00");
  });
});
