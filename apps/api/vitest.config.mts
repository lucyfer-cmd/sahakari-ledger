import { defineConfig } from "vitest/config";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      // Tests that need a real database only run when TEST_DATABASE_URL is set.
      DATABASE_URL: testDatabaseUrl ?? "postgresql://test:test@localhost:5432/test",
      JWT_SECRET: "test-only-secret-that-is-at-least-32-characters-long",
      LOGIN_RATE_LIMIT_MAX: "1000",
      TDS_RATE_BP: "500",
    },
    // Database tests share one database, so run test files one after another.
    fileParallelism: !testDatabaseUrl,
    globalSetup: testDatabaseUrl ? ["./src/test/global-setup.ts"] : [],
  },
});
