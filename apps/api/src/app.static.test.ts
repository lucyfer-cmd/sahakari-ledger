import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app";

afterEach(() => {
  delete process.env.WEB_DIST;
});

describe("serving the built web app", () => {
  it("serves index.html for app pages but never for API routes", async () => {
    const dir = mkdtempSync(join(tmpdir(), "web-"));
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>Sahakari</title>");
    writeFileSync(join(dir, "app.js"), "console.log('hi')");
    process.env.WEB_DIST = dir;
    const app = createApp();

    expect((await request(app).get("/")).text).toContain("<title>Sahakari</title>");
    expect((await request(app).get("/members/123")).text).toContain("<title>Sahakari</title>");
    expect((await request(app).get("/app.js")).text).toContain("console.log");

    const missingApi = await request(app).get("/api/nope");
    expect(missingApi.status).toBe(404);
    expect(missingApi.body.error.code).toBe("NOT_FOUND");
    expect((await request(app).get("/api/health")).body.status).toBe("ok");
  });

  it("does nothing when there is no built web app", async () => {
    process.env.WEB_DIST = join(tmpdir(), "does-not-exist-" + Date.now());
    const res = await request(createApp()).get("/");
    expect(res.status).toBe(404);
  });
});
