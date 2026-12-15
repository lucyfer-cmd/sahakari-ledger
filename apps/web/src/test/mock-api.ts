import { vi } from "vitest";
import type { AuthUser } from "../auth/types";

export const TEST_USER: AuthUser = {
  id: "user-1",
  email: "admin@coop.test",
  fullName: "Sita Sharma",
  role: "ADMIN",
};

export const TEST_PASSWORD = "correct-password";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function apiError(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } });
}

/** Build a non-200 response for a route handler. */
export const respond = (status: number, body: unknown) => ({ __status: status, body });

type RouteHandler = unknown | ((request: { body: unknown; url: string }) => unknown);

interface MockApiOptions {
  /** Extra routes, keyed like "GET /api/members" (query string ignored). Return a body, or respond(status, body). */
  routes?: Record<string, RouteHandler>;
  /** The user who already has a valid session cookie, if any. */
  signedInAs?: AuthUser | null;
  /** Make every login attempt fail with this API error code. */
  loginFailsWith?: { status: number; code: string };
  /** Make every request fail as if the server were unreachable. */
  offline?: boolean;
}

/** A tiny fake of the API, installed as the global fetch for one test. */
export function mockApi(options: MockApiOptions = {}) {
  let currentUser = options.signedInAs ?? null;
  const requests: Array<{ url: string; method: string; body: unknown }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    requests.push({ url, method, body });

    if (options.offline) throw new TypeError("Failed to fetch");

    const custom = options.routes?.[`${method} ${url.split("?")[0]}`];
    if (custom !== undefined) {
      const result = typeof custom === "function" ? custom({ body, url }) : custom;
      if (typeof result === "object" && result !== null && "__status" in result) {
        const { __status, body: payload } = result as { __status: number; body: unknown };
        return json(__status, payload);
      }
      return json(200, result);
    }

    if (url === "/api/health") return json(200, { status: "ok" });

    if (url === "/api/auth/me") {
      return currentUser
        ? json(200, { user: currentUser })
        : apiError(401, "UNAUTHENTICATED", "Please sign in");
    }

    if (url === "/api/auth/login") {
      if (options.loginFailsWith) {
        const { status, code } = options.loginFailsWith;
        return apiError(status, code, "Login failed");
      }
      if (body?.email === TEST_USER.email && body?.password === TEST_PASSWORD) {
        currentUser = TEST_USER;
        return json(200, { user: TEST_USER });
      }
      return apiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    if (url === "/api/auth/logout") {
      currentUser = null;
      return new Response(null, { status: 204 });
    }

    return apiError(404, "NOT_FOUND", "Route not found");
  });

  vi.stubGlobal("fetch", fetchMock);

  return {
    requests,
    /** Simulate the server ending the session (for example, the token expired). */
    endSession() {
      currentUser = null;
    },
    requestsTo: (url: string) => requests.filter((request) => request.url === url),
  };
}
