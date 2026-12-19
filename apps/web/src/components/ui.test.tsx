import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { Alert, Field, Pagination, memberLabel, useErrorText } from "./ui";

function ErrorProbe({ error }: { error: unknown }) {
  const errorText = useErrorText();
  return <p>{errorText(error)}</p>;
}

describe("Pagination", () => {
  it("disables Previous on page 1 and Next on the final page", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Pagination page={1} pageSize={20} total={45} onChange={onChange} />,
    );

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeEnabled();
    await user.click(next);
    expect(onChange).toHaveBeenCalledWith(2);

    rerender(<Pagination page={3} pageSize={20} total={45} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
  });

  it("shows page 1 of 1 when there are zero records", () => {
    render(<Pagination page={1} pageSize={20} total={0} onChange={() => {}} />);

    expect(screen.getByText(/Page 1 of 1/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});

describe("Field and Alert accessibility", () => {
  it("hides the hint when an error message is shown", () => {
    const { rerender } = render(
      <Field id="phone" label="Phone" hint="10 digits">
        <input id="phone" />
      </Field>,
    );
    expect(screen.getByText("10 digits")).toBeInTheDocument();

    rerender(
      <Field id="phone" label="Phone" hint="10 digits" error="Required">
        <input id="phone" />
      </Field>,
    );
    expect(screen.queryByText("10 digits")).not.toBeInTheDocument();
    expect(screen.getByText("Required")).toHaveAttribute("id", "phone-error");
  });

  it("uses role=alert for errors and role=status for non-error notices", () => {
    const { rerender } = render(<Alert tone="error">Failed</Alert>);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");

    rerender(<Alert tone="success">Saved</Alert>);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });
});

describe("memberLabel and useErrorText", () => {
  it("prefers the Nepali name in Nepali locale when available", () => {
    const member = { fullName: "Sita Sharma", fullNameNe: "सीता शर्मा" };
    expect(memberLabel(member, "en")).toBe("Sita Sharma");
    expect(memberLabel(member, "ne")).toBe("सीता शर्मा");
    expect(memberLabel({ fullName: "Sita Sharma", fullNameNe: null }, "ne")).toBe("Sita Sharma");
  });

  it("translates known ApiError codes and falls back for unknown errors", () => {
    const { rerender } = render(
      <ErrorProbe error={new ApiError(409, "INSUFFICIENT_FUNDS", "Low", { balance: "250.00" })} />,
    );
    expect(screen.getByText(/Rs\. 250\.00/)).toBeInTheDocument();

    rerender(<ErrorProbe error={new Error("unexpected")} />);
    expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
  });
});
