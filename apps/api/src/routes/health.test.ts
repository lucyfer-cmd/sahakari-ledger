import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());

vi.mock("../db/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { createApp } from "../app";

const app = createApp();

describe("GET /api/health/db", () => {
  beforeEach(() => {
    queryRaw.mockReset();
  });

  it("reports connected when the query succeeds", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);

    const res = await request(app).get("/api/health/db");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", database: "connected" });
  });

  it("returns 503 when the database is unreachable", async () => {
    queryRaw.mockRejectedValue(new Error("connection refused"));

    const res = await request(app).get("/api/health/db");

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DB_UNAVAILABLE");
  });
});
