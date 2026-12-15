import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma";
import { api, createUser, hasDatabase, resetDatabase, type TestUser } from "../test/helpers";

type Who = "anonymous" | "MEMBER" | "COLLECTOR" | "ACCOUNTANT" | "ADMIN";

// [method, path, who -> expected status]. 404/400 count as "allowed in" for routes that need a real id or body.
const ALLOWED = new Set([200, 400, 404]);

const MATRIX: Array<[string, string, Record<Who, "allow" | 401 | 403>]> = [
  [
    "GET",
    "/api/dashboard",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/members",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/savings/accounts",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/loans",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/ledger/accounts",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/ledger/journal",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/reports/trial-balance",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/reports/daily-collection",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "GET",
    "/api/reports/loan-aging",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/loans/preview",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/loans",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/savings/accounts",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/savings/interest/preview",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/savings/interest/post",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/members",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "PATCH",
    "/api/members/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/savings/accounts/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b/deposit",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/savings/accounts/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b/withdraw",
    { anonymous: 401, MEMBER: 403, COLLECTOR: 403, ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
  [
    "POST",
    "/api/loans/3f2b8d3e-3f2b-4d3e-8f2b-3f2b8d3e3f2b/payments",
    { anonymous: 401, MEMBER: 403, COLLECTOR: "allow", ACCOUNTANT: "allow", ADMIN: "allow" },
  ],
];

describe.skipIf(!hasDatabase)("who may do what", () => {
  const users = {} as Record<Exclude<Who, "anonymous">, TestUser>;

  beforeEach(async () => {
    await resetDatabase();
    for (const role of ["MEMBER", "COLLECTOR", "ACCOUNTANT", "ADMIN"] as const) {
      users[role] = await createUser(role);
    }
  });
  afterAll(() => prisma.$disconnect());

  for (const [method, path, expectations] of MATRIX) {
    it(`${method} ${path.replace(/[0-9a-f-]{36}/, ":id")}`, async () => {
      for (const who of Object.keys(expectations) as Who[]) {
        const expected = expectations[who];
        let req = api()[method.toLowerCase() as "get" | "post" | "patch"](path);
        if (who !== "anonymous") req = req.set("Cookie", users[who].cookie);
        const res = await req.send(method === "GET" ? undefined : {});

        if (expected === "allow") {
          expect(ALLOWED.has(res.status) || res.status === 201, `${who}: got ${res.status}`).toBe(
            true,
          );
          expect([401, 403], `${who} was refused`).not.toContain(res.status);
        } else {
          expect(res.status, `${who} on ${method} ${path}`).toBe(expected);
        }
      }
    });
  }
});
