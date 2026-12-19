import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ScheduleRow } from "../api/types";
import { ScheduleTable } from "./ScheduleTable";

const previewRows: ScheduleRow[] = [
  {
    number: 1,
    dueDate: "2027-01-09",
    principalDue: "1000.00",
    interestDue: "100.00",
    totalDue: "1100.00",
  },
  {
    number: 2,
    dueDate: "2027-02-09",
    principalDue: "1000.00",
    interestDue: "90.00",
    totalDue: "1090.00",
  },
];

describe("ScheduleTable", () => {
  it("omits balance and status columns for loan previews", () => {
    render(<ScheduleTable rows={previewRows} />);

    expect(screen.getByRole("table", { name: "Repayment schedule" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /Status/i })).not.toBeInTheDocument();
    expect(screen.getByText("1,100.00")).toBeInTheDocument();
  });

  it("renders balance due and status badges for active loan schedules", () => {
    render(
      <ScheduleTable
        rows={[
          { ...previewRows[0]!, status: "PAID", balance: "0.00" },
          { ...previewRows[1]!, status: "OVERDUE", balance: "1090.00" },
        ]}
      />,
    );

    expect(screen.getByRole("columnheader", { name: /Status/i })).toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });
});
