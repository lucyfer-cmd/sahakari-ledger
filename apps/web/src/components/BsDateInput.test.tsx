import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { BsDateInput } from "./BsDateInput";

function Harness({ onChange }: { onChange: (iso: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <BsDateInput
      id="d"
      label="Date"
      value={value}
      onChange={(iso) => {
        setValue(iso);
        onChange(iso);
      }}
    />
  );
}

describe("BsDateInput", () => {
  it("turns a typed Bikram Sambat date into the Gregorian date the API wants", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);

    await user.type(screen.getByLabelText("Date (BS)"), "2083-08-23");

    expect(onChange).toHaveBeenLastCalledWith("2026-12-09");
    expect(screen.getByText(/23 Mangsir 2083/)).toBeInTheDocument();
    expect(screen.getByText(/AD 2026-12-09/)).toBeInTheDocument();
  });

  it("accepts Nepali digits and slashes", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);

    await user.type(screen.getByLabelText("Date (BS)"), "२०८३/०८/२३");

    expect(onChange).toHaveBeenLastCalledWith("2026-12-09");
  });

  it("reports impossible dates and clears the value", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Harness onChange={onChange} />);

    await user.type(screen.getByLabelText("Date (BS)"), "2083-08-45");

    expect(onChange).toHaveBeenLastCalledWith("");
    expect(screen.getByText("Enter a valid BS date, like 2083-08-23.")).toBeInTheDocument();
    expect(screen.getByLabelText("Date (BS)")).toHaveAttribute("aria-invalid", "true");
  });
});
