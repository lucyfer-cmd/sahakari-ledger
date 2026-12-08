import type { Response } from "express";
import { env } from "../config/env";

export const AUTH_COOKIE = "sahakari_token";

// httpOnly keeps the token away from page scripts; sameSite=strict stops other
// sites from making the browser send it (CSRF protection).
const baseOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api",
} as const;

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE, token, { ...baseOptions, maxAge: env.JWT_EXPIRES_SECONDS * 1000 });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE, baseOptions);
}
