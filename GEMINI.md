# GEMINI.md - VN Household Accounting Lite

This document provides essential context and instructions for AI agents working on the **VN Household Accounting Lite** project.

## Project Overview
A specialized accounting and tax compliance system for Vietnamese household businesses (**Hộ Kinh Doanh - HKD**), designed to automate bookkeeping according to **Circular 88/2021/TT-BTC** and **Circular 40/2021/TT-BTC**.

### Core Technologies
- **Backend:** Node.js (v20+), Express 4, TypeScript 5, Prisma 5 (PostgreSQL).
- **Frontend (Web):** React 19, TypeScript, Vite, Ant Design, Zustand, React Router 7.
- **Frontend (Mobile):** React Native (Expo SDK 53), TypeScript, Expo Router.
- **Infrastructure:** Docker, Docker Compose, GitHub Actions.

## Project Structure
The project is organized as a monorepo:
- `backend/`: API server, business logic, and database migrations.
- `frontend/`: React web application.
- `frontend/mobile/`: React Native (Expo) mobile application.
- `docs/`: Technical documentation and compliance roadmaps.

## Building and Running

### Prerequisites
- Node.js ≥ 20
- PostgreSQL ≥ 15
- Docker (optional)

### Backend Setup
```bash
cd backend
npm install
cp .env.example .env  # Configure DATABASE_URL
npm run db:generate
npm run db:migrate:dev
npm run dev           # Starts server on http://localhost:3000
```

### Frontend (Web) Setup
```bash
cd frontend
npm install
npm run dev           # Starts Vite on http://localhost:5173
```

### Mobile Setup
```bash
cd frontend/mobile
npm install
npx expo start
```

## Development Conventions

### Architecture & Logic
- **Controller-Service Pattern:** Controllers handle HTTP transport; all business logic must reside in `backend/src/services/`.
- **Stateless Tax Engine:** Tax calculations (`taxCalculation.ts`) and calendar logic (`taxCalendar.ts`) should remain pure and stateless for high testability.
- **Validation:** Use **Zod** for all request body and environment variable validation.
- **Database:** Prisma is the source of truth for the schema. Never use raw SQL unless absolutely necessary.

### Coding Standards
- **TypeScript:** Strict mode is enabled. Avoid `any` at all costs.
- **Formatting:** Prettier is used project-wide. Run `npm run format` before committing.
- **Linting:** ESLint is configured for both backend and frontend.
- **Testing:** 
  - Backend: Vitest + Supertest.
  - Frontend: Vitest + React Testing Library (Unit/Component), Playwright (E2E).
  - Use `npm test` in respective directories.

### Compliance
All financial and tax logic must align with:
- **Circular 88/2021/TT-BTC:** Bookkeeping for HKD.
- **Circular 40/2021/TT-BTC:** Tax administration for HKD.
- **Decree 123/2020/ND-CP:** E-invoice regulations.

## Key Files
- `backend/prisma/schema.prisma`: The database schema and source of truth for data models.
- `backend/src/services/taxCalculation.ts`: Core engine for VAT and PIT calculations.
- `docs/architecture.md`: High-level system design.
- `frontend/src/store/`: Zustand stores for global state management.
