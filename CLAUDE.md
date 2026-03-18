# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

Monorepo for Vietnamese household business accounting, targeting hộ kinh doanh (household businesses) under Vietnamese tax law. Three sub-projects:

- `backend/` — Express + TypeScript + Prisma REST API (port 3000)
- `frontend/` — React 19 + Vite web app (port 5173)
- `frontend/mobile/` — Expo SDK 53 React Native app

## Common Commands

### Backend

```bash
cd backend
npm run dev              # Start dev server with hot reload
npm test                 # Run all tests once (Vitest)
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report
npm run lint             # ESLint
npm run lint:fix         # ESLint with auto-fix
npm run build            # Compile TypeScript to dist/

# Database
npm run db:generate      # Generate Prisma client
npm run db:migrate:dev   # Create + apply migration (dev)
npm run db:migrate       # Apply migrations (production)
npm run db:studio        # Prisma Studio GUI
npm run db:seed          # Seed database
```

To run a single test file:
```bash
cd backend
npx vitest run src/tests/taxCalculation.test.ts
```

### Frontend (Web)

```bash
cd frontend
npm run dev              # Start Vite dev server
npm test                 # Unit tests (Vitest + RTL)
npm run test:e2e         # Playwright E2E tests
npm run test:e2e:ui      # Interactive Playwright UI
npm run build            # Production build
npm run lint             # ESLint
```

### Mobile

```bash
cd frontend/mobile
npx expo start           # Start Expo dev server
npm test                 # Jest tests
npx expo start --android
npx expo start --ios
```

### Docker (Backend + PostgreSQL)

```bash
cd backend
docker-compose up --build   # Starts PostgreSQL 15 + API on port 3000
```

## Architecture

### Backend: Controller-Service Pattern

All business logic lives in `src/services/`; controllers (`src/controllers/`) are thin HTTP handlers that parse requests and call services. Never put business logic in controllers.

**Key services:**
- `services/taxCalculation.ts` — Pure, stateless VAT + PIT calculation engine; no side effects
- `services/taxCalendar.ts` — Tax deadline calculations
- `services/invoice/` — E-invoice processing (Thông tư 78/2021) with provider adapters (MISA, Viettel-S, VNPT)
- `services/bank/` — Bank statement parsers (MB, TCB, VCB, VPB) + reconciliation engine
- `services/analytics/` — Forecast, health score, caching
- `services/payroll/calculator.ts` — Payroll calculation

Routes are declared in `src/routes/` and registered via `src/routes/index.ts`. All resource routes are nested under `/api/businesses/:businessId/...` for multi-business isolation.

**Database:** PostgreSQL 15 via Prisma 5. Schema at `prisma/schema.prisma`. Money fields use `Decimal(18,2)`; quantities use `Decimal(18,3)`. Transactions use double-entry bookkeeping (`debitAccountId`, `creditAccountId`).

**Validation:** Zod schemas used in services/controllers for all incoming request data.

**Auth:** JWT middleware in `src/middleware/authenticate.ts` (in progress).

### Frontend (Web)

- **Routing:** React Router v7, page components in `src/pages/`
- **State:** Zustand stores in `src/store/`
- **Data fetching:** TanStack React Query
- **UI:** Ant Design v6
- **i18n:** i18next with Vietnamese + English in `src/i18n/locales/`

### Frontend (Mobile)

- **Routing:** Expo Router v4
- **State:** Zustand
- **Forms:** React Hook Form + Zod
- **Deep link scheme:** `vnaccounting://`
- **App ID:** `com.vnaccounting.lite`

## Vietnamese Tax Compliance

The tax engine implements specific Vietnamese regulations — do not simplify or genericize these:

- **Circular 88/2021/TT-BTC** — Simplified accounting for household businesses
- **Circular 40/2021/TT-BTC** — VAT and PIT for household businesses
- **Decree 123/2020/ND-CP** — E-invoice requirements

VAT has two methods: `DIRECT` (revenue × flat rate) and `DEDUCTION` (input/output VAT offset). PIT thresholds and rates are defined in `src/config/payrollRates.ts`.

## Testing Conventions

- **Backend tests:** Vitest + Supertest, located in `src/tests/`; test setup in `src/tests/setup.ts` which sets `DATABASE_URL`, `NODE_ENV`, and `PORT`
- **Frontend tests:** Vitest + React Testing Library; setup at `src/test/setup.ts`
- **E2E:** Playwright, auto-starts dev server; base URL `http://localhost:5173`
- **Mobile tests:** Jest + Jest Expo

CI (`.github/workflows/ci.yml` in `backend/`) runs: type-check → lint → test:coverage → build against a real PostgreSQL service (no mocks).

## Code Style

- TypeScript strict mode everywhere
- Prettier: 2-space indent, semicolons, single quotes, 100-char line width
- ESLint enforced; run `lint:fix` before committing
- Conventional Commits format: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`
