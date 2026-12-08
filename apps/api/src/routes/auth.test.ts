import bcrypt from "bcryptjs";
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());

vi.mock("../db/prisma", () => ({ prisma: { user: { findUnique } } }));

import { createApp } from "../app";
import { authenticate, requireRole } from "../auth/middleware";
import { signToken } from "../auth/token";
import { errorHandler } from "../middleware/error-handler";
import { createAuthRouter } from "./auth";

const PASSWORD = "correct-horse-battery";

const baseUser = {
  id: "user-1",
  email: "admin@coop.test",
  passwordHash: bcrypt.hashSync(PASSWORD, 4), // low cost keeps tests fast
  fullName: "Test Admin",
  role: "ADMIN" as const,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const app = createApp();

function cookieFrom(res: request.Response): string {
  const header = res.headers["set-cookie"];
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  const cookie = cookies.find((c) => c.startsWith("sahakari_token="));
  if (!cookie) throw new Error("No auth cookie was set");
  return cookie;
}

beforeEach(() => {
  findUnique.mockReset();
});

describe("POST /api/auth/login", () => {
  it("signs in with the right credentials and sets a secure session cookie", async () => {
    findUnique.mockResolvedValue(baseUser);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@coop.test", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: "user-1",
      email: "admin@coop.test",
      fullName: "Test Admin",
      role: "ADMIN",
    });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
    expect(JSON.stringify(res.body)).not.toContain("$2");

    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api/);
    expect(cookie).toMatch(/Max-Age=28800/);
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("normalises the email (case and spaces) before looking it up", async () => {
    findUnique.mockResolvedValue(baseUser);

    await request(app)
      .post("/api/auth/login")
      .send({ email: "  Admin@Coop.TEST ", password: PASSWORD });

    expect(findUnique).toHaveBeenCalledWith({ where: { email: "admin@coop.test" } });
  });

  it("gives the same error for a wrong password, unknown email and inactive account", async () => {
    findUnique.mockResolvedValueOnce(baseUser);
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@coop.test", password: "wrong-password-here" });

    findUnique.mockResolvedValueOnce(null);
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@coop.test", password: PASSWORD });

    findUnique.mockResolvedValueOnce({ ...baseUser, isActive: false });
    const inactive = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@coop.test", password: PASSWORD });

    for (const res of [wrongPassword, unknownEmail, inactive]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
      expect(res.body.error.message).toBe("Invalid email or password");
      expect(res.headers["set-cookie"]).toBeUndefined();
    }
  }, 20_000);

  it("rejects missing or malformed fields with details", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "not-an-email" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toContain("email");
    expect(fields).toContain("password");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("rejects a request with no body", async () => {
    const res = await request(app).post("/api/auth/login");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("login rate limiting", () => {
  it("returns 429 after too many attempts", async () => {
    const limited = express();
    limited.use(express.json());
    limited.use("/auth", createAuthRouter({ loginLimitMax: 3 }));
    limited.use(errorHandler);
    findUnique.mockResolvedValue(null);

    const attempt = () =>
      request(limited)
        .post("/auth/login")
        .send({ email: "a@coop.test", password: "whatever-pass" });

    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const blocked = await attempt();

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("TOO_MANY_ATTEMPTS");
  }, 20_000);
});

describe("GET /api/auth/me", () => {
  it("returns the signed-in user", async () => {
    findUnique.mockResolvedValue(baseUser);
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@coop.test", password: PASSWORD });

    const res = await request(app).get("/api/auth/me").set("Cookie", cookieFrom(login));

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: "user-1",
      email: "admin@coop.test",
      fullName: "Test Admin",
      role: "ADMIN",
    });
    expect(findUnique).toHaveBeenLastCalledWith({ where: { id: "user-1" } });
  });

  it("requires a cookie", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects a forged cookie", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", "sahakari_token=not.a.real-token");
    expect(res.status).toBe(401);
  });

  it("rejects a valid token once the account is deactivated or deleted", async () => {
    const token = signToken({ id: "user-1", role: "ADMIN" });

    findUnique.mockResolvedValueOnce({ ...baseUser, isActive: false });
    const deactivated = await request(app)
      .get("/api/auth/me")
      .set("Cookie", `sahakari_token=${token}`);

    findUnique.mockResolvedValueOnce(null);
    const deleted = await request(app).get("/api/auth/me").set("Cookie", `sahakari_token=${token}`);

    expect(deactivated.status).toBe(401);
    expect(deleted.status).toBe(401);
  });

  it("uses the role currently in the database, not the one in the token", async () => {
    const token = signToken({ id: "user-1", role: "ADMIN" });
    findUnique.mockResolvedValue({ ...baseUser, role: "COLLECTOR" });

    const res = await request(app).get("/api/auth/me").set("Cookie", `sahakari_token=${token}`);

    expect(res.body.user.role).toBe("COLLECTOR");
  });
});

describe("POST /api/auth/logout", () => {
  it("clears the session cookie", async () => {
    const res = await request(app).post("/api/auth/logout");

    expect(res.status).toBe(204);
    const cookie = cookieFrom(res);
    expect(cookie).toMatch(/sahakari_token=;/);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cookie).toMatch(/Path=\/api/);
  });
});

describe("requireRole", () => {
  const guarded = express();
  guarded.use(cookieParser());
  guarded.get("/admin-only", authenticate, requireRole("ADMIN"), (_req, res) => {
    res.json({ ok: true });
  });
  guarded.get("/staff", authenticate, requireRole("ADMIN", "ACCOUNTANT"), (_req, res) => {
    res.json({ ok: true });
  });
  guarded.use(errorHandler);

  const cookieFor = (role: "ADMIN" | "ACCOUNTANT" | "COLLECTOR") =>
    `sahakari_token=${signToken({ id: "user-1", role })}`;

  it("allows a listed role", async () => {
    findUnique.mockResolvedValue({ ...baseUser, role: "ACCOUNTANT" });
    const res = await request(guarded).get("/staff").set("Cookie", cookieFor("ACCOUNTANT"));
    expect(res.status).toBe(200);
  });

  it("returns 403 for a role that is not listed", async () => {
    findUnique.mockResolvedValue({ ...baseUser, role: "COLLECTOR" });
    const res = await request(guarded).get("/admin-only").set("Cookie", cookieFor("COLLECTOR"));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("returns 401, not 403, when nobody is signed in", async () => {
    const res = await request(guarded).get("/admin-only");
    expect(res.status).toBe(401);
  });
});
