export const ROLES = ["ADMIN", "ACCOUNTANT", "COLLECTOR", "MEMBER"] as const;

export type Role = (typeof ROLES)[number];

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}
