# Sahakari Ledger (सहकारी खाता)

A full-stack ledger and accounting system for savings and credit
cooperatives (SACCOS) in Nepal.

## Features (planned)

- Member and nominee management
- Savings accounts: regular, fixed and recurring deposits
- Loans with flat and declining-balance repayment schedules
- Double-entry general ledger with trial balance and balance sheet
- Interest calculation with configurable TDS
- Bikram Sambat (BS) dates and Nepali fiscal year (Shrawan start)
- NPR formatting in lakh/crore, with optional Nepali numerals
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
```

Run the API and the web app in two terminals:

```bash
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:5173
```

## Scripts

| Command           | What it does               |
| ----------------- | -------------------------- |
| `npm run dev:api` | Start API with auto-reload |
| `npm run dev:web` | Start React dev server     |
| `npm test`        | Run all tests              |
| `npm run lint`    | Lint the whole repo        |
| `npm run build`   | Build all apps             |

## Dates

The API stores Gregorian (AD) dates and converts to Bikram Sambat (BS) for display.
Conversion lives in `apps/api/src/utils/bs-date.ts` and supports BS 2000 to 2090
(AD 1943-04-14 to 2034-04-13). The Nepali fiscal year runs from Shrawan 1 to the
last day of Asar.

## Status

Under active development.

## License

MIT
