import type { RequestHandler } from "express";

/**
 * API responses carry member and account data, so browsers and proxies must not
 * keep copies of them (for example in the back/forward cache of a shared counter PC).
 */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};
