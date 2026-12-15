/** An error response from the API, or a failure to reach it (status 0). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Called when any API request (except login/logout/session checks) answers 401. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  /** Do not treat a 401 as "session expired" (used by login, logout and the session check). */
  skipUnauthorizedHandler?: boolean;
}

function readError(data: unknown): { code: string; message: string; details?: unknown } {
  if (typeof data === "object" && data !== null && "error" in data) {
    const { error } = data as { error: { code?: unknown; message?: unknown; details?: unknown } };
    if (typeof error?.code === "string" && typeof error?.message === "string") {
      return { code: error.code, message: error.message, details: error.details };
    }
  }
  return { code: "UNKNOWN_ERROR", message: "Unexpected response from the server" };
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined;

  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? (hasBody ? "POST" : "GET"),
      headers: hasBody
        ? { Accept: "application/json", "Content-Type": "application/json" }
        : { Accept: "application/json" },
      body: hasBody ? JSON.stringify(options.body) : undefined,
      credentials: "same-origin", // the session cookie travels with same-origin requests
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server");
  }

  if (res.status === 204) return undefined as T;

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON (for example a proxy error page); handled below.
  }

  if (!res.ok) {
    if (res.status === 401 && !options.skipUnauthorizedHandler) unauthorizedHandler?.();
    const { code, message, details } = readError(data);
    throw new ApiError(res.status, code, message, details);
  }

  return data as T;
}
