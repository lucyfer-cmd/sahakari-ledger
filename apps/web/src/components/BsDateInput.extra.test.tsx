import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BsDateInput } from "./BsDateInput";

describe("BsDateInput external updates and custom errors", () => {
  it("syncs the displayed BS text when the controlled value changes externally", () => {
    const { rerender } = render(
      <BsDateInput id="from" label="From" value="2026-12-09" onChange={() => {}} />,
    );
    expect(screen.getByLabelText("From (BS)")).toHaveValue("2083-08-23");

    rerender(<BsDateInput id="from" label="From" value="2024-04-13" onChange={() => {}} />);
    expect(screen.getByLabelText("From (BS)")).toHaveValue("2081-01-01");
  });

  it("displays an explicit error prop and accepts dot separators", async () => {
    const values: string[] = [];
    const user = userEvent.setup();
    render(
      <BsDateInput
        id="dob"
        label="Birth date"
        value=""
        error="Birth date is required."
        onChange={(iso) => values.push(iso)}
      />,
    );

    expect(screen.getByText("Birth date is required.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Birth date (BS)"), "2081.01.01");
    expect(values.at(-1)).toBe("2024-04-13");
  });
});
