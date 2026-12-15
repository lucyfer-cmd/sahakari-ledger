import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiFetch, setUnauthorizedHandler } from "../api/client";
import type { AuthUser } from "./types";

export type AuthState =
  | { status: "loading" }
  | {
      status: "unauthenticated";
      /** "signed-out": the person chose to sign out. "expired": the server ended the session. */
      reason: "none" | "signed-out" | "expired";
    }
  | { status: "authenticated"; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  // On first load, ask the API whether the browser already has a valid session cookie.
  useEffect(() => {
    const controller = new AbortController();

    apiFetch<{ user: AuthUser }>("/api/auth/me", {
      signal: controller.signal,
      skipUnauthorizedHandler: true,
    })
      .then(({ user }) => setState({ status: "authenticated", user }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "unauthenticated", reason: "none" });
      });

    return () => controller.abort();
  }, []);

  // If any later request is rejected with 401, the session has ended.
  useEffect(() => {
    setUnauthorizedHandler(() =>
      setState((current) =>
        current.status === "authenticated"
          ? { status: "unauthenticated", reason: "expired" }
          : current,
      ),
    );
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await apiFetch<{ user: AuthUser }>("/api/auth/login", {
      body: { email, password },
      skipUnauthorizedHandler: true,
    });
    setState({ status: "authenticated", user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST", skipUnauthorizedHandler: true });
    } finally {
      // Leave the signed-in screens even if the request failed.
      setState({ status: "unauthenticated", reason: "signed-out" });
    }
  }, []);

  const value = useMemo(() => ({ state, login, logout }), [state, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
