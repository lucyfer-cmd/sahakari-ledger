import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  DATABASE_URL: z.string().startsWith("postgres", "must be a PostgreSQL connection URL"),
  JWT_SECRET: z
    .string()
    .min(32, "must be at least 32 characters")
    .refine(
      (secret) => !secret.startsWith("replace-with"),
      "set a real secret, not the placeholder",
    ),
  JWT_EXPIRES_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(8 * 60 * 60),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  /** Tax deducted at source on savings interest, in basis points (500 = 5%). Confirm the rate with your accountant. */
  TDS_RATE_BP: z.coerce.number().int().min(0).max(10_000).default(500),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
  console.error(`Invalid environment configuration:\n${problems.join("\n")}`);
  process.exit(1);
}

export const env = parsed.data;
