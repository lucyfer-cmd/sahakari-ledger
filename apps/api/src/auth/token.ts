import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { ROLES, type Role } from "./roles";

const payloadSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(ROLES),
});

export interface TokenPayload {
  userId: string;
  role: Role;
}

export function signToken(user: { id: string; role: Role }): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_SECONDS,
  });
}

/** Returns the payload, or null if the token is invalid, tampered with or expired. */
export function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    const payload = payloadSchema.safeParse(decoded);
    if (!payload.success) return null;
    return { userId: payload.data.sub, role: payload.data.role };
  } catch {
    return null;
  }
}
