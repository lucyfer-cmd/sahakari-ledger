export const ROLES = ["ADMIN", "ACCOUNTANT", "COLLECTOR", "MEMBER"] as const;

export type Role = (typeof ROLES)[number];

/** ADMIN and ACCOUNTANT run the books: ledger, reports, withdrawals, new loans. */
export const MANAGER_ROLES = ["ADMIN", "ACCOUNTANT"] as const satisfies readonly Role[];

/** Everyone who works at the cooperative. COLLECTORs take deposits and instalments. */
export const STAFF_ROLES = [...MANAGER_ROLES, "COLLECTOR"] as const satisfies readonly Role[];
