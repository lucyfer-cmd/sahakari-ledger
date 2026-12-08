import type { RequestHandler } from "express";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import { AUTH_COOKIE } from "./cookie";
import type { Role } from "./roles";
import { verifyToken } from "./token";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

/** Requires a valid login cookie and loads the current user from the database. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const cookie: unknown = req.cookies?.[AUTH_COOKIE];
  const payload = typeof cookie === "string" ? verifyToken(cookie) : null;
  if (!payload) {
    throw new HttpError(401, "UNAUTHENTICATED", "Please sign in");
  }

  // Look the user up every time so deactivating an account or changing a role
  // takes effect immediately, not when the token expires.
  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user || !user.isActive) {
    throw new HttpError(401, "UNAUTHENTICATED", "Please sign in");
  }

  req.user = { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
  next();
};

/** Use after `authenticate`: allows only the listed roles. */
export function requireRole(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in");
    if (!allowed.includes(req.user.role)) {
      throw new HttpError(403, "FORBIDDEN", "You do not have permission to do this");
    }
    next();
  };
}
