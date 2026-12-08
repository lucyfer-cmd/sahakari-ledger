import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { env } from "../config/env";
import { signToken, verifyToken } from "./token";

describe("tokens", () => {
  it("round-trips the user id and role", () => {
    const token = signToken({ id: "user-1", role: "ACCOUNTANT" });
    expect(verifyToken(token)).toEqual({ userId: "user-1", role: "ACCOUNTANT" });
  });

  it("rejects garbage and tampered tokens", () => {
    expect(verifyToken("not-a-token")).toBeNull();
    expect(verifyToken("")).toBeNull();

    const token = signToken({ id: "user-1", role: "COLLECTOR" });
    const [header, , signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ sub: "user-1", role: "ADMIN" })).toString(
      "base64url",
    );
    expect(verifyToken(`${header}.${forged}.${signature}`)).toBeNull();
  });

  it("rejects tokens signed with a different secret", () => {
    const foreign = jwt.sign({ role: "ADMIN" }, "x".repeat(40), { subject: "user-1" });
    expect(verifyToken(foreign)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const expired = jwt.sign({ role: "ADMIN" }, env.JWT_SECRET, {
      subject: "user-1",
      expiresIn: -10,
    });
    expect(verifyToken(expired)).toBeNull();
  });

  it("rejects unsigned tokens (alg none)", () => {
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify({ sub: "user-1", role: "ADMIN" })).toString(
      "base64url",
    );
    expect(verifyToken(`${header}.${body}.`)).toBeNull();
  });

  it("rejects a validly signed token with an unknown role", () => {
    const odd = jwt.sign({ role: "SUPERUSER" }, env.JWT_SECRET, { subject: "user-1" });
    expect(verifyToken(odd)).toBeNull();
  });
});
