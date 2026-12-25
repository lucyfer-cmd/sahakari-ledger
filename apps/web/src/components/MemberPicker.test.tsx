import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockApi, TEST_USER } from "../test/mock-api";
import { MemberPicker } from "./MemberPicker";

function Harness({ initialValue = "" }: { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <MemberPicker id="member" label="Member" value={value} onChange={setValue} />
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MemberPicker", () => {
  it("lists active members and updates selection when chosen", async () => {
    const api = mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/members": {
          items: [
            {
              id: "m-1",
              memberNo: 7,
              fullName: "Ram Bahadur",
              fullNameNe: "राम बहादुर",
              phone: "9841000000",
              status: "ACTIVE",
              joinedOn: "2026-12-09",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        },
      },
    });
    const user = userEvent.setup();
    render(<Harness />);

    const select = screen.getByLabelText("Member");
    expect(await screen.findByRole("option", { name: /M-0007 · Ram Bahadur/ })).toBeInTheDocument();

    await user.selectOptions(select, "m-1");
    expect(select).toHaveValue("m-1");

    await user.type(screen.getByLabelText("Search"), "Ram");
    expect(api.requests.some((req) => req.url.includes("search=Ram"))).toBe(true);
  });

  it("loads a preselected member even if they are not on the first search page", async () => {
    mockApi({
      signedInAs: TEST_USER,
      routes: {
        "GET /api/members": { items: [], total: 0, page: 1, pageSize: 20 },
        "GET /api/members/m-99": {
          member: {
            id: "m-99",
            memberNo: 99,
            fullName: "Gita Adhikari",
            fullNameNe: null,
            gender: "FEMALE",
            dateOfBirth: "1990-01-01",
            phone: "9841999999",
            address: "Lalitpur",
            citizenshipNo: "22-01-70-999",
            panNo: null,
            status: "ACTIVE",
            joinedOn: "2026-12-09",
            nominees: [],
            savingsAccounts: [],
            loans: [],
          },
        },
      },
    });

    render(<Harness initialValue="m-99" />);
    expect(
      await screen.findByRole("option", { name: /M-0099 · Gita Adhikari/ }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Member")).toHaveValue("m-99");
  });
});
