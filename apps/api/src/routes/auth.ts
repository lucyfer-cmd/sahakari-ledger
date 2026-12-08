import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { clearAuthCookie, setAuthCookie } from "../auth/cookie";
import { authenticate } from "../auth/middleware";
import { getDummyHash, verifyPassword } from "../auth/password";
import { signToken } from "../auth/token";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { HttpError } from "../errors";
import { parseOrThrow } from "../validation";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("must be a valid email address")),
  password: z.string().min(1, "is required").max(200, "is too long"),
});

const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

export interface AuthRouterOptions {
  /** Failed-or-not login attempts allowed per IP in 15 minutes. */
  loginLimitMax?: number;
}

export function createAuthRouter(options: AuthRouterOptions = {}) {
  const router = Router();
  router.use(noStore);

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: options.loginLimitMax ?? env.LOGIN_RATE_LIMIT_MAX,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, "TOO_MANY_ATTEMPTS", "Too many login attempts. Try again later.")),
  });

  router.post("/login", loginLimiter, async (req, res) => {
    const { email, password } = parseOrThrow(loginSchema, req.body);

    const user = await prisma.user.findUnique({ where: { email } });

    // Always run one bcrypt comparison, and give the same answer for every failure,
    // so the response does not reveal whether an email has an account.
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
    if (!user || !passwordOk || !user.isActive) {
      throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    setAuthCookie(res, signToken(user));
    res.json({
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    });
  });

  router.post("/logout", (_req, res) => {
    clearAuthCookie(res);
    res.status(204).end();
  });

  router.get("/me", authenticate, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
