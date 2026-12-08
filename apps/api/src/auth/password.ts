import bcrypt from "bcryptjs";
import { z } from "zod";

const BCRYPT_COST = 12;

/** bcrypt only uses the first 72 bytes, so longer passwords are rejected rather than truncated. */
const MAX_PASSWORD_BYTES = 72;

/** Rules for choosing a new password (not applied at login). */
export const passwordSchema = z
  .string()
  .min(10, "must be at least 10 characters")
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= MAX_PASSWORD_BYTES,
    `must be at most ${MAX_PASSWORD_BYTES} bytes`,
  );

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

let dummyHash: Promise<string> | undefined;

/**
 * A real hash that no password matches. Login compares against it when the email is
 * unknown, so unknown and known emails take about the same time to answer.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword("not-a-real-password-for-timing-only");
  return dummyHash;
}
