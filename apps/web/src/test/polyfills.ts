/**
 * Makes the test environment behave the same on every Node version.
 *
 * - Node 25+ defines its own global `localStorage`, which is `undefined` unless a
 *   file is configured, and that hides the browser simulator's working one.
 * - Node's built-in `Request` refuses every `AbortSignal` the simulator provides,
 *   which breaks the router's navigation requests.
 *
 * This file only affects tests; the real app runs in a real browser.
 */

function storageWorks(name: "localStorage" | "sessionStorage"): boolean {
  try {
    return typeof globalThis[name]?.setItem === "function";
  } catch {
    return false;
  }
}

for (const name of ["localStorage", "sessionStorage"] as const) {
  if (storageWorks(name)) continue;
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
    key: (index: number) => [...data.keys()][index] ?? null,
    get length() {
      return data.size;
    },
  };
  Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
}

/**
 * Stand-in for `Request` in tests. The router builds one for every navigation but this
 * app has no loaders or actions, so it only needs the basic read-only parts.
 */
class TestRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  readonly signal: AbortSignal;
  readonly body: BodyInit | null;
  readonly bodyUsed = false;
  readonly credentials = "same-origin";

  constructor(input: RequestInfo | URL | TestRequest, init: RequestInit = {}) {
    const source = input instanceof TestRequest ? input : undefined;
    const target = source?.url ?? (input instanceof URL ? input.href : String(input));
    this.url = new URL(target, "http://localhost").href;
    this.method = (init.method ?? source?.method ?? "GET").toUpperCase();
    this.headers = new Headers(init.headers ?? source?.headers);
    this.signal = init.signal ?? source?.signal ?? new AbortController().signal;
    this.body = init.body ?? source?.body ?? null;
  }

  clone(): TestRequest {
    return new TestRequest(this);
  }
}
Object.defineProperty(globalThis, "Request", {
  value: TestRequest,
  configurable: true,
  writable: true,
});
