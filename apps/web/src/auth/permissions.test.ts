import { describe, expect, it } from "vitest";
import { isManager, isStaff } from "./permissions";

describe("role permission helpers", () => {
  it("treats ADMIN and ACCOUNTANT as managers", () => {
    expect(isManager("ADMIN")).toBe(true);
    expect(isManager("ACCOUNTANT")).toBe(true);
    expect(isManager("COLLECTOR")).toBe(false);
    expect(isManager("MEMBER")).toBe(false);
    expect(isManager(undefined)).toBe(false);
  });

  it("treats managers and COLLECTOR as staff", () => {
    expect(isStaff("ADMIN")).toBe(true);
    expect(isStaff("ACCOUNTANT")).toBe(true);
    expect(isStaff("COLLECTOR")).toBe(true);
    expect(isStaff("MEMBER")).toBe(false);
    expect(isStaff(undefined)).toBe(false);
  });
});
