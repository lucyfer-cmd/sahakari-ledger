# Sahakari Ledger (सहकारी खाता)

A full-stack ledger and accounting system for savings and credit
cooperatives (SACCOS) in Nepal.

## Features

- Member and nominee management with active/inactive balance safeguards
- Savings accounts with deposits, withdrawals, running balances and period-locked interest runs
- Loans with flat and declining-balance repayment schedules and oldest-first instalment collection
- Double-entry general ledger with immutable journal entries, trial balance, daily collection, loan aging and member statements
- Daily closing-balance interest calculation with configurable TDS
- Bikram Sambat (BS) dates and Nepali fiscal year (Shrawan start)
- NPR formatting in lakh/crore, with Nepali numerals supported in both display and inputs
- Nepali and English interface
- Role-based access: admin, accountant, collector, member

## Tech stack

| Layer    | Technology                                            |
| -------- | ----------------------------------------------------- |
| Backend  | Node.js 22, TypeScript, Express, Prisma, PostgreSQL   |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query |
| Testing  | Vitest, Supertest, React Testing Library              |

## Repository structure

    apps/
      api/   Express REST API
      web/   React frontend

## Prerequisites

- Node.js 22 LTS
- PostgreSQL 16+ (installed locally)
- Git

## Getting started

```bash
npm install
cp apps/api/.env.example apps/api/.env
# edit apps/api/.env with your PostgreSQL DATABASE_URL and a 32+ character JWT_SECRET
npm run db:generate -w apps/api
npm run db:setup -w apps/api
npm run db:seed -w apps/api
```

Run the API and the web app in two terminals:

```bash
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:5173
```

To populate a demo database with realistic cooperative data and serve the built frontend and API together on port 4000, see [DEMO-GUIDE.md](DEMO-GUIDE.md) (`npm run build && npm run demo:setup && npm run demo:start`).

## Scripts

| Command             | What it does               |
| ------------------- | -------------------------- |
| `npm run dev:api`   | Start API with auto-reload |
| `npm run dev:web`   | Start React dev server     |
| `npm test`          | Run all tests              |
| `npm run lint`      | Lint the whole repo        |
| `npm run typecheck` | Type-check all apps        |
| `npm run build`     | Build all apps             |

## Dates

The API stores Gregorian (AD) dates and converts to Bikram Sambat (BS) for display.
Conversion lives in `apps/api/src/utils/bs-date.ts` and supports BS 2000 to 2090
(AD 1943-04-14 to 2034-04-13). The Nepali fiscal year runs from Shrawan 1 to the
last day of Asar.

## Money

Amounts are handled as integer paisa (`bigint`), never floating point. Utilities in
`apps/api/src/utils/money.ts` format NPR with lakh/crore grouping (`Rs. 12,34,567.89`),
render Nepali numerals (`रू १२,३४,५६७.८९`), parse typed amounts strictly, and write
amounts in words for cheques and receipts.

## Frontend

The React app (`apps/web`) has a sidebar layout with routes for Dashboard, Members,
Savings, Loans and Reports. The interface is available in English and Nepali; the
choice is remembered in the browser. Translations live in `apps/web/src/i18n/`, and
the Nepali file must contain every key the English file has (the compiler checks this).

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) for development conventions and database test instructions, and [SECURITY.md](SECURITY.md) for vulnerability disclosure and production deployment guidelines.

## License

MIT
