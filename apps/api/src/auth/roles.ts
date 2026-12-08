export const ROLES = ["ADMIN", "ACCOUNTANT", "COLLECTOR", "MEMBER"] as const;

export type Role = (typeof ROLES)[number];
