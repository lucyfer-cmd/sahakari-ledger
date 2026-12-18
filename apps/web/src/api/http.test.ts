import { afterEach, describe, expect, it, vi } from "vitest";
import { http, query } from "./http";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("query", () => {
  it("returns an empty string when there are no populated values", () => {
    expect(query({})).toBe("");
    expect(query({ search: "", status: undefined, page: null })).toBe("");
  });

  it("encodes present string and numeric parameters", () => {
    expect(query({ search: "Ram Bahadur", page: 2, pageSize: 20 })).toBe(
      "?search=Ram+Bahadur&page=2&pageSize=20",
    );
  });

  it("keeps zero values while omitting empty strings", () => {
    expect(query({ offset: 0, filter: "" })).toBe("?offset=0");
  });
});

describe("http helpers", () => {
  it("routes get, post and patch through fetch with the expected method and body", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await http.get("/api/members");
    await http.post("/api/auth/logout");
    await http.patch("/api/members/1", { fullName: "Sita" });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "GET" });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ method: "POST", body: "{}" });
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ fullName: "Sita" }),
    });
  });
});
