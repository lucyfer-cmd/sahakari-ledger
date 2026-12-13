# Contributing to Sahakari Ledger

Thanks for helping improve Sahakari Ledger. This guide explains how to set up the
project, the conventions we follow, and how to get a change merged.

## Setup

1. Install **Node.js 22** (see `.nvmrc`) and **PostgreSQL 16+**.
2. Install dependencies and create the API environment file:

   ```bash
   npm install
   cp apps/api/.env.example apps/api/.env
   ```

3. Edit `apps/api/.env` and set `DATABASE_URL` and `JWT_SECRET`.
4. Generate the Prisma client and create the database:

   ```bash
   npm run db:generate -w apps/api
   npm run db:setup -w apps/api
   npm run db:seed -w apps/api
   ```

## Day-to-day commands

| Command           | What it does                               |
| ----------------- | ------------------------------------------ |
| `npm run dev:api` | Start the API with auto-reload (port 4000) |
| `npm run dev:web` | Start the React dev server (port 5173)     |
| `npm test`        | Run every test in both apps                |
| `npm run lint`    | Lint the whole repository                  |
| `npm run format`  | Format everything with Prettier            |
| `npm run build`   | Type-check and build both apps             |

### Database tests

Tests that need PostgreSQL are skipped unless `TEST_DATABASE_URL` is set. The test
database is **wiped** before every run, so its name must contain `test`:

```bash
TEST_DATABASE_URL=postgresql://postgres:password@localhost:5432/sahakari_test npm test -w apps/api
```

## Conventions

- **Money is integer paisa (`bigint`).** Never use floating point for amounts. Parse
  text with `parseNpr` and send amounts as decimal strings.
- **Dates are stored in AD** and shown in Bikram Sambat. Use the helpers in
  `apps/api/src/lib/dates.ts` rather than `new Date()` arithmetic.
- **Every ledger posting must balance.** Go through `apps/api/src/ledger/journal.ts`.
- **Translations:** add every new English string in `apps/web/src/i18n/en.ts` and its
  Nepali version in `ne.ts`. The compiler fails if a Nepali key is missing.
- The money, numeral and date utilities exist in both apps. Keep the copies
  identical: `apps/web/src/lib/shared-code.test.ts` checks this.

## Commits

We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(api): add loan prepayment
fix(web): keep the selected member after saving
docs: explain the interest posting run
```

Common types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`. Use the scope
`api` or `web` when a change touches only one app.

A pre-commit hook runs ESLint and Prettier on staged files.

## Pull requests

1. Create a branch from `main`.
2. Keep the change focused and add tests for new behaviour.
3. Make sure `npm run lint`, `npm test` and `npm run build` pass. CI runs the same checks.
4. Describe what changed and why, and include screenshots for UI changes.
