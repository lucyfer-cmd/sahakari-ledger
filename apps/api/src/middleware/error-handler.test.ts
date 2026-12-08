import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../errors";
import { errorHandler } from "./error-handler";

function appThatThrows(error: unknown) {
  const app = express();
  app.use(express.json());
  app.get("/boom", () => {
    throw error;
  });
  app.post("/echo", (req, res) => {
    res.json(req.body);
  });
  app.use(errorHandler);
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("errorHandler", () => {
  it("sends HttpError status, code, message and details", async () => {
    const app = appThatThrows(
      new HttpError(409, "CONFLICT", "Already exists", [{ field: "email" }]),
    );
    const res = await request(app).get("/boom");

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: "CONFLICT", message: "Already exists", details: [{ field: "email" }] },
    });
  });

  it("omits details when there are none", async () => {
    const res = await request(appThatThrows(new HttpError(403, "FORBIDDEN", "No"))).get("/boom");
    expect(res.body).toEqual({ error: { code: "FORBIDDEN", message: "No" } });
  });

  it("returns 400 for malformed JSON instead of a 500", async () => {
    const res = await request(appThatThrows(new Error("unused")))
      .post("/echo")
      .set("Content-Type", "application/json")
      .send("{ not json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });

  it("returns 413 for oversized bodies", async () => {
    const res = await request(appThatThrows(new Error("unused")))
      .post("/echo")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ big: "x".repeat(200_000) }));

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("hides the details of unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(appThatThrows(new Error("secret database password"))).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(res.body)).not.toContain("secret");
  });
});
