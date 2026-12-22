import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COOKIE } from "../auth/cookie";
import type { Role } from "../auth/roles";
import { signToken } from "../auth/token";

const findUniqueUser = vi.hoisted(() => vi.fn());

vi.mock("../db/prisma", () => ({
  prisma: {
    user: { findUnique: findUniqueUser },
    $queryRaw: vi.fn(),
  },
}));

import { createApp } from "../app";

const app = createApp();

function authCookie(role: Role): string {
  const token = signToken({ id: `user-${role.toLowerCase()}`, role });
  return `${AUTH_COOKIE}=${token}`;
}

describe("route role and parameter guards", () => {
  beforeEach(() => {
    findUniqueUser.mockReset();
  });

  it("rejects MEMBER users from staff routes and COLLECTOR users from manager routes", async () => {
    findUniqueUser.mockImplementation(({ where }: { where: { id: string } }) => {
      const role = where.id.replace("user-", "").toUpperCase() as Role;
      return Promise.resolve({
        id: where.id,
        email: `${where.id}@sahakari.test`,
        fullName: role,
        role,
        isActive: true,
      });
    });

    const memberRes = await request(app).get("/api/members").set("Cookie", authCookie("MEMBER"));
    expect(memberRes.status).toBe(403);
    expect(memberRes.body.error.code).toBe("FORBIDDEN");

    const collectorLedger = await request(app)
      .get("/api/ledger/accounts")
      .set("Cookie", authCookie("COLLECTOR"));
    expect(collectorLedger.status).toBe(403);
    expect(collectorLedger.body.error.code).toBe("FORBIDDEN");

    const collectorReports = await request(app)
      .get("/api/reports/trial-balance")
      .set("Cookie", authCookie("COLLECTOR"));
    expect(collectorReports.status).toBe(403);

    const collectorWithdraw = await request(app)
      .post("/api/savings/accounts/3f1c7f9e-8a2b-4c3d-9e4f-5a6b7c8d9e0f/withdraw")
      .set("Cookie", authCookie("COLLECTOR"))
      .send({ amount: "100" });
    expect(collectorWithdraw.status).toBe(403);
  });

  it("returns 400 VALIDATION_ERROR for malformed UUIDs and dates before querying domain tables", async () => {
    findUniqueUser.mockResolvedValue({
      id: "user-admin",
      email: "admin@sahakari.test",
      fullName: "Admin",
      role: "ADMIN",
      isActive: true,
    });

    const badMemberId = await request(app)
      .get("/api/members/not-a-uuid")
      .set("Cookie", authCookie("ADMIN"));
    expect(badMemberId.status).toBe(400);
    expect(badMemberId.body.error.code).toBe("VALIDATION_ERROR");

    const badAsOf = await request(app)
      .get("/api/reports/trial-balance?asOf=2026-99-99")
      .set("Cookie", authCookie("ADMIN"));
    expect(badAsOf.status).toBe(400);
    expect(badAsOf.body.error.code).toBe("VALIDATION_ERROR");
  });
});
