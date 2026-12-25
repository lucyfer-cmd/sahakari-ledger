# Architecture overview

Sahakari Ledger is a TypeScript monorepo (`apps/api` and `apps/web`) built around double-entry cooperative accounting, exact integer money and Bikram Sambat dates.

## Core invariants

1. **Exact money (`bigint` paisa)**
   - Every monetary column in PostgreSQL is `BIGINT` holding integer paisa (`Rs. 1.00 = 100n`).
   - Floating-point numbers are never accepted for money at API boundaries; JSON payloads carry exact decimal strings (`"1500.50"`), validated and parsed into `bigint`.
2. **Balanced, immutable ledger**
   - Every financial event (savings deposit/withdrawal, interest posting, loan disbursement/repayment, manual adjustment) writes a `JournalEntry` and two or more `JournalLine` rows inside the same PostgreSQL transaction via `postJournal`.
   - `validateJournalLines` enforces at least two lines, non-negative amounts, either debit or credit per line, and `SUM(debit) === SUM(credit)`.
   - Database triggers in the initial migration also forbid updating or deleting posted ledger rows and reject negative savings balances.
3. **Calendar separation (AD in storage, BS at the counter)**
   - Dates are stored in PostgreSQL `DATE` columns (Gregorian) and represented in Node.js at UTC midnight (`apps/api/src/lib/dates.ts`) so server timezones never shift a date.
   - "Today" is always evaluated in Nepal time (`UTC+05:45`).
   - Counter staff view and type Bikram Sambat dates (`BsDateInput`), which convert deterministically using the BS 2000–2090 calendar table.
4. **Period locking and row locking**
   - Posting savings interest records an `InterestRun` up to `toDate`; `assertPeriodOpen` blocks any back-dated deposit or withdrawal on or before that date.
   - Withdrawals and loan repayments acquire `SELECT ... FOR UPDATE` row locks inside their transaction to prevent concurrent overdrafts or double allocations.

## Request flow (`apps/api`)

- `app.ts` wires `helmet`, `cors`, JSON body parsing, cookies, `Cache-Control: no-store` on `/api`, route groups, static serving of `apps/web/dist` when present, and centralized `HttpError` serialization.
- `authenticate` verifies the `sahakari_token` `httpOnly` JWT cookie and reloads the user from PostgreSQL on every request so role changes or account deactivation take effect immediately.
- `requireRole` gates routes using `STAFF_ROLES` (`ADMIN`, `ACCOUNTANT`, `COLLECTOR`) and `MANAGER_ROLES` (`ADMIN`, `ACCOUNTANT`).

## Frontend structure (`apps/web`)

- React + React Router + TanStack Query + Tailwind CSS.
- `apiFetch` wraps `fetch` with same-origin credentials and triggers session expiry handling on `401`.
- `i18n` provides English (`en.ts`) and Nepali (`ne.ts`) translations; TypeScript and `i18n.test.ts` enforce complete key parity.
- Shared pure utilities (`bs-date.ts`, `money.ts`, `nepali-numerals.ts`) are kept byte-identical between `apps/api/src/utils` and `apps/web/src/lib`, verified by `shared-code.test.ts`.
