import type { NextFunction, Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE } from "./cookie";
import { signToken } from "./token";

const findUniqueUser = vi.hoisted(() => vi.fn());

vi.mock("../db/prisma", () => ({
  prisma: { user: { findUnique: findUniqueUser } },
}));

import { authenticate, requireRole } from "./middleware";

describe("authenticate middleware", () => {
  beforeEach(() => {
    findUniqueUser.mockReset();
  });

  it("rejects missing, non-string or tampered cookies without hitting the database", async () => {
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    await expect(authenticate({ cookies: {} } as Request, res, next)).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
    await expect(
      authenticate({ cookies: { [AUTH_COOKIE]: "not-a-jwt" } } as unknown as Request, res, next),
    ).rejects.toMatchObject({ status: 401 });
    expect(findUniqueUser).not.toHaveBeenCalled();
  });

  it("loads the active user onto req.user and rejects deactivated users", async () => {
    const token = signToken({ id: "u-1", role: "COLLECTOR" });
    const res = {} as Response;
    const next = vi.fn();

    findUniqueUser.mockResolvedValueOnce({
      id: "u-1",
      email: "c@coop.test",
      fullName: "Collector",
      role: "ACCOUNTANT", // upgraded role in DB takes immediate effect
      isActive: true,
    });
    const req = { cookies: { [AUTH_COOKIE]: token } } as unknown as Request;
    await authenticate(req, res, next);
    expect(req.user?.role).toBe("ACCOUNTANT");
    expect(next).toHaveBeenCalledTimes(1);

    findUniqueUser.mockResolvedValueOnce({
      id: "u-1",
      email: "c@coop.test",
      fullName: "Collector",
      role: "COLLECTOR",
      isActive: false,
    });
    await expect(
      authenticate({ cookies: { [AUTH_COOKIE]: token } } as unknown as Request, res, next),
    ).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });
});

describe("requireRole middleware", () => {
  it("throws 401 when req.user is missing and 403 when the role is not permitted", () => {
    const guard = requireRole("ADMIN", "ACCOUNTANT");
    const res = {} as Response;
    const next = vi.fn();

    expect(() => guard({} as Request, res, next)).toThrowError("Please sign in");
    expect(() =>
      guard(
        {
          user: { id: "u-2", email: "c@coop.test", fullName: "C", role: "COLLECTOR" },
        } as Request,
        res,
        next,
      ),
    ).toThrowError("You do not have permission to do this");

    guard(
      {
        user: { id: "u-3", email: "a@coop.test", fullName: "A", role: "ACCOUNTANT" },
      } as Request,
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);
  });
});
