import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app";

const app = createApp();

describe("GET /api/health", () => {
  it("returns service status", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("sahakari-ledger-api");
  });
});

describe("unknown routes", () => {
  it("returns a JSON 404", async () => {
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});

describe("caching", () => {
  it("tells browsers not to store API responses", async () => {
    const health = await request(app).get("/api/health");
    const missing = await request(app).get("/api/does-not-exist");
    const unauthenticated = await request(app).get("/api/members");

    expect(health.headers["cache-control"]).toBe("no-store");
    expect(missing.headers["cache-control"]).toBe("no-store");
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.headers["cache-control"]).toBe("no-store");
  });
});
