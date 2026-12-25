import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch, setUnauthorizedHandler } from "./client";

function respond(status: number, body?: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe("apiFetch", () => {
  it("returns parsed JSON for successful responses", async () => {
    respond(200, { hello: "world" });
    await expect(apiFetch("/api/thing")).resolves.toEqual({ hello: "world" });
  });

  it("sends JSON bodies with POST and same-origin credentials", async () => {
    respond(200, {});
    await apiFetch("/api/thing", { body: { a: 1 } });

    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ a: 1 }));
    expect(init.credentials).toBe("same-origin");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("returns undefined for 204 responses", async () => {
    respond(204);
    await expect(apiFetch("/api/thing", { method: "POST" })).resolves.toBeUndefined();
  });

  it("throws an ApiError carrying the API's code, message and details", async () => {
    respond(400, {
      error: { code: "VALIDATION_ERROR", message: "Bad", details: [{ field: "email" }] },
    });

    const error = await apiFetch("/api/thing").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Bad",
      details: [{ field: "email" }],
    });
  });

  it("copes with error responses that are not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 })),
    );

    await expect(apiFetch("/api/thing")).rejects.toMatchObject({
      status: 502,
      code: "UNKNOWN_ERROR",
    });
  });

  it("reports an unreachable server as NETWORK_ERROR with status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(apiFetch("/api/thing")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("calls the unauthorized handler on 401, unless told to skip it", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    respond(401, { error: { code: "UNAUTHENTICATED", message: "Please sign in" } });

    await apiFetch("/api/thing").catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);

    await apiFetch("/api/thing", { skipUnauthorizedHandler: true }).catch(() => {});
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("rethrows AbortError without wrapping it in ApiError", async () => {
    const abortError = new DOMException("The operation was aborted.", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

    await expect(apiFetch("/api/thing")).rejects.toBe(abortError);
  });
});
