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

    npm install

Setup instructions for each app will be added as they are built.

## Status

Under active development.

## License

MIT
