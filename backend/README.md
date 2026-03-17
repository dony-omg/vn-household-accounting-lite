# Backend — Node.js / Express / PostgreSQL

Server-side API for the Web Application MVP. Built with **TypeScript**, **Express**, and **Prisma ORM** (PostgreSQL).

---

## Tech stack

| Layer         | Choice                    |
| ------------- | ------------------------- |
| Runtime       | Node.js 20+               |
| Language      | TypeScript 5 (strict mode)|
| Framework     | Express 4                 |
| ORM           | Prisma 5                  |
| Database      | PostgreSQL 15+            |
| Linting       | ESLint + @typescript-eslint|
| Formatting    | Prettier                  |
| Request logs  | Morgan                    |

---

## Prerequisites

- Node.js ≥ 20
- PostgreSQL ≥ 15 running locally (or a remote connection string)
- `npm` or `pnpm`

---

## Local setup

```bash
# 1. Install dependencies
npm install

# 2. Copy environment config and fill in your DB credentials
cp .env.example .env

# 3. Generate Prisma client
npm run db:generate

# 4. Run migrations (creates the database schema)
npm run db:migrate:dev

# 5. (Optional) Seed the database with example data
npm run db:seed

# 6. Start the dev server (hot-reload via ts-node-dev)
npm run dev
```

The server listens on `http://localhost:3000` by default.

---

## Folder structure

```
src/
├── config/         # env validation, Prisma singleton
├── controllers/    # request handlers (thin — delegate to services)
├── middleware/     # logger, error handler, auth (future)
├── models/         # TypeScript types / domain models (non-Prisma)
├── routes/         # Express routers
├── services/       # business logic
└── index.ts        # process entry-point (boot, graceful shutdown)
prisma/
├── schema.prisma   # DB schema & Prisma config
└── seed.ts         # optional seed script
```

---

## Key endpoints

| Method | Path         | Description           |
| ------ | ------------ | --------------------- |
| GET    | /api/health  | Health & DB liveness  |

---

## Database schema approach

Prisma is used as the ORM for type-safe query building and migration management:

- **Migrations** are stored in `prisma/migrations/` and version-controlled.
- Run `npm run db:migrate:dev` locally to create and apply new migrations.
- Run `npm run db:migrate` in CI/staging/production to apply existing migrations.
- The initial schema includes a `users` table as a starting point. Additional models (e.g., `items`, `sessions`) will be added per feature.

---

## Available scripts

| Script              | Description                          |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Start dev server with hot-reload     |
| `npm run build`     | Compile TypeScript to `dist/`        |
| `npm run start`     | Run compiled production build        |
| `npm run lint`      | Run ESLint                           |
| `npm run lint:fix`  | Auto-fix ESLint issues               |
| `npm run format`    | Format code with Prettier            |
| `npm run db:generate`     | Regenerate Prisma client       |
| `npm run db:migrate:dev`  | Create + apply new migration   |
| `npm run db:migrate`      | Apply migrations (prod/CI)     |
| `npm run db:studio`       | Open Prisma Studio GUI         |
| `npm run db:seed`         | Seed the database              |
