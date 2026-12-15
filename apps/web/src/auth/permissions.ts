import { useAuth } from "./AuthContext";
import type { Role } from "./types";

/** ADMIN and ACCOUNTANT run the books; COLLECTORs take deposits and instalments. */
export const isManager = (role: Role | undefined): boolean =>
  role === "ADMIN" || role === "ACCOUNTANT";
export const isStaff = (role: Role | undefined): boolean => isManager(role) || role === "COLLECTOR";

export function useRole(): Role | undefined {
  const { state } = useAuth();
  return state.status === "authenticated" ? state.user.role : undefined;
}
