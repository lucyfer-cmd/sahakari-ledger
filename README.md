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
npm run dev -w apps/api
```

The API runs at http://localhost:4000. Check http://localhost:4000/api/health.

## Scripts

| Command                   | What it does               |
| ------------------------- | -------------------------- |
| `npm run dev -w apps/api` | Start API with auto-reload |
| `npm test`                | Run all tests              |
| `npm run lint`            | Lint the whole repo        |
| `npm run build`           | Build all apps             |

## Status

Under active development.

## License

MIT
