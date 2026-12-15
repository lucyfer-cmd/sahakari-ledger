import type { Request } from "express";
import { HttpError } from "../errors";

/** The id of the signed-in user (routes using this sit behind `authenticate`). */
export function userIdOf(req: Request): string {
  if (!req.user) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in");
  return req.user.id;
}
