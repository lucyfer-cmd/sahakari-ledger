import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { HttpError } from "../errors";
import { userIdOf } from "./context";
import { AUTH_COOKIE, clearAuthCookie, setAuthCookie } from "./cookie";

describe("userIdOf", () => {
  it("returns the signed-in user's id", () => {
    const req = {
      user: { id: "user-123", email: "a@b.com", fullName: "Asha", role: "ADMIN" },
    } as unknown as Request;

    expect(userIdOf(req)).toBe("user-123");
  });

  it("throws a 401 HttpError when no user is attached to the request", () => {
    const req = {} as Request;

    expect(() => userIdOf(req)).toThrow(HttpError);
    expect(() => userIdOf(req)).toThrow("Please sign in");
  });
});

describe("auth cookies", () => {
  it("sets an httpOnly strict cookie scoped to /api", () => {
    const cookie = vi.fn();
    const res = { cookie } as unknown as Response;

    setAuthCookie(res, "jwt-token");

    expect(cookie).toHaveBeenCalledWith(
      AUTH_COOKIE,
      "jwt-token",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "strict",
        path: "/api",
      }),
    );
    const options = cookie.mock.calls[0]?.[2] as { maxAge?: number };
    expect(options.maxAge).toBeGreaterThan(0);
  });

  it("clears the cookie with matching base options", () => {
    const clearCookie = vi.fn();
    const res = { clearCookie } as unknown as Response;

    clearAuthCookie(res);

    expect(clearCookie).toHaveBeenCalledWith(
      AUTH_COOKIE,
      expect.objectContaining({
        httpOnly: true,
        sameSite: "strict",
        path: "/api",
      }),
    );
  });
});
