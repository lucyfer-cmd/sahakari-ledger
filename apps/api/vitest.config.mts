import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      JWT_SECRET: "test-only-secret-that-is-at-least-32-characters-long",
      LOGIN_RATE_LIMIT_MAX: "100",
    },
  },
});
