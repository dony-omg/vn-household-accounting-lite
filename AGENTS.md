# Repository Guidelines

## Project Structure & Module Organization

This repository is a TypeScript monorepo with three app surfaces:

- `backend/`: Express API, Prisma schema in `backend/prisma/`, tests in `backend/src/tests/`.
- `frontend/`: Vite + React web app, with UI in `frontend/src/components/`, route pages in `frontend/src/pages/`, Zustand stores in `frontend/src/store/`, and E2E specs in `frontend/e2e/`.
- `frontend/mobile/`: Expo mobile app with screens, navigation, and shared mobile utilities under `frontend/mobile/src/`.
- `docs/`: architecture, setup, API, and compliance notes. Read these before changing data models or tax logic.

## Build, Test, and Development Commands

Run commands from the relevant app directory:

- `cd backend && npm run dev`: start the API with hot reload on port `3000`.
- `cd backend && npm run build`: compile TypeScript to `backend/dist/`.
- `cd backend && npm run db:migrate:dev`: create and apply Prisma migrations locally.
- `cd frontend && npm run dev`: start the web app with Vite on port `5173`.
- `cd frontend && npm run build`: type-check and build the production web bundle.
- `cd frontend && npm run test:e2e`: run Playwright browser tests.
- `cd frontend/mobile && npm start`: launch the Expo dev server.

## Coding Style & Naming Conventions

Use TypeScript throughout. Prettier is configured for 2-space indentation, semicolons, single quotes, and 100-character lines. Run `cd backend && npm run format` for backend files and `cd frontend && npx prettier --write .` for web changes when needed. Use `PascalCase` for React components and screen files, `camelCase` for functions and stores, and keep route/controller/service names aligned by feature, for example `transactions.ts`, `transaction.controller.ts`, and `transactionStore.ts`.

## Testing Guidelines

Backend and web unit tests use Vitest; web E2E uses Playwright; mobile uses Jest. Name tests `*.test.ts` or `*.test.tsx`. Add backend tests in `backend/src/tests/` and frontend tests in `frontend/src/test/`. Run `npm run test:coverage` in `backend/` or `frontend/` before opening a PR if you touched business logic.

## Commit & Pull Request Guidelines

Git history follows Conventional Commit style such as `feat: ...` and `docs: ...`. Keep subjects imperative and scoped to one change. PRs should include a short summary, affected areas (`backend`, `frontend`, `mobile`, `docs`), linked issues if any, and screenshots or recordings for UI changes. Call out schema, env, or tax-rule changes explicitly.

## Security & Configuration Tips

Do not commit `.env` files, API keys, or production database URLs. Validate Prisma and tax-related changes against `docs/data-model.md`, `docs/api.md`, and `docs/tax-compliance.md` before merging.
