# System Architecture

## Overview

VN-Household-Accounting-Lite is a monorepo full-stack application composed of three layers:

```
┌─────────────────────┐   ┌──────────────────────┐
│  React Web App      │   │  React Native Mobile  │
│  (Vite + TypeScript)│   │  (Expo)               │
└────────┬────────────┘   └──────────┬────────────┘
         │  REST / JSON              │
         ▼                           ▼
┌────────────────────────────────────────────────┐
│              Express API Server                │
│      Node.js 20 LTS · TypeScript · Prisma      │
└─────────────────────┬──────────────────────────┘
                      │
              ┌───────▼────────┐
              │  PostgreSQL 15 │
              └────────────────┘
```

## Technology Stack

| Layer | Technology | Version |
|---|---|---|
| API Runtime | Node.js | 20 LTS |
| API Framework | Express | 4.x |
| Language | TypeScript | 5.x |
| ORM | Prisma | 5.x |
| Database | PostgreSQL | 15+ |
| Validation | Zod | 3.x |
| Tests | Vitest + Supertest | — |
| Web Frontend | React + Vite | 18.x / 5.x |
| Mobile Frontend | React Native (Expo) | SDK 52 |
| State Management | Zustand | — |
| Containerization | Docker + docker-compose | — |
| CI/CD | GitHub Actions | — |

## Backend Module Structure

```
backend/src/
├── app.ts              # Express application setup
├── index.ts            # Server entry point
├── config/             # Environment config, constants
├── controllers/        # Route handlers — thin, delegate to services
│   ├── business.controller.ts
│   ├── transaction.controller.ts
│   ├── inventory.controller.ts
│   ├── invoice.controller.ts
│   ├── vatInvoice.controller.ts
│   ├── taxPeriod.controller.ts
│   ├── analytics.controller.ts
│   ├── bank.controller.ts
│   ├── crm.controller.ts
│   ├── payroll.controller.ts
│   ├── ocr.controller.ts
│   ├── location.controller.ts
│   ├── notifications.controller.ts
│   ├── user.controller.ts
│   └── activityLog.controller.ts
├── services/           # Business logic layer
│   ├── taxCalculation.ts    # VAT + PIT engine
│   ├── taxCalendar.ts       # Deadline calculation
│   ├── invoice/             # E-invoice processing
│   ├── bank/                # Bank import & reconciliation
│   ├── analytics/           # Financial analytics
│   ├── crm/                 # Customer/supplier management
│   ├── notifications/       # Alert and notification engine
│   ├── ocr/                 # Receipt OCR processing
│   └── payroll/             # Payroll calculation
├── routes/             # Express router declarations
├── middleware/         # Auth, error handling, request logging
└── tests/              # Unit + integration tests (Vitest)
```

## Frontend Module Structure

```
frontend/src/
├── pages/              # Route-level page components
│   ├── HomePage.tsx
│   ├── TransactionsPage.tsx
│   ├── ReportingPage.tsx
│   ├── InventoryPage.tsx
│   ├── EInvoicePage.tsx
│   ├── BankingPage.tsx
│   ├── AnalyticsPage.tsx
│   ├── CrmPage.tsx
│   ├── PayrollPage.tsx
│   ├── ReceiptCapturePage.tsx
│   ├── LocationsPage.tsx
│   ├── NotificationsPage.tsx
│   └── SettingsPage.tsx
├── components/         # Reusable UI components
├── services/           # API client functions
├── store/              # Zustand global state
├── hooks/              # Custom React hooks
├── i18n/               # Internationalization (Vietnamese / English)
├── types/              # TypeScript type definitions
└── utils/              # Utility functions
```

## Design Principles

- **Controller → Service**: Controllers handle HTTP request/response only. All business logic lives in services.
- **Prisma as the single source of truth**: No raw SQL. Schema-first migrations.
- **Zod validation at the boundary**: All incoming request bodies are validated with Zod schemas before reaching controllers.
- **Multi-business isolation**: Every resource is scoped to a `businessId`. No cross-business data leakage.
- **Tax engine is pure**: `taxCalculation.ts` and `taxCalendar.ts` are stateless — no DB calls, fully unit-testable.

## Deployment

- Docker Compose for local and staging environments (`backend/docker-compose.yml`, `backend/Dockerfile`)
- GitHub Actions CI/CD pipeline (`.github/workflows/`)
- Environment variables loaded from `.env` — see `backend/src/config/` for required vars

## Key Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API server port (default: 3000) |
| `JWT_SECRET` | Auth token signing secret |
| `EINVOICE_PROVIDER_URL` | E-invoice provider endpoint |
| `BANK_API_KEY` | Banking integration API key |
| `OCR_API_KEY` | Receipt OCR service key |
