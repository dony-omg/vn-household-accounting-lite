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

## Docker / local deployment

```bash
# Start PostgreSQL + API (production build)
docker-compose up --build

# API available at http://localhost:3000
# DB available at localhost:5432
```

---

## API specification (REST)

Base path: `/api`

### Health

| Method | Path         | Description          |
| ------ | ------------ | -------------------- |
| GET    | /health      | Health & DB liveness |

### Business Profiles (`/businesses`)

| Method | Path                    | Description                    |
| ------ | ----------------------- | ------------------------------ |
| GET    | /businesses             | List all business profiles     |
| POST   | /businesses             | Create a business profile      |
| GET    | /businesses/:id         | Get a business profile         |
| PATCH  | /businesses/:id         | Update a business profile      |

### Transactions (`/businesses/:id/transactions`)

| Method | Path          | Description              |
| ------ | ------------- | ------------------------ |
| GET    | /             | List transactions        |
| POST   | /             | Create a transaction     |
| GET    | /:txId        | Get a transaction        |
| PATCH  | /:txId        | Update a transaction     |
| DELETE | /:txId        | Delete a transaction     |

### Transaction Categories (`/businesses/:id/categories`)

| Method | Path   | Description          |
| ------ | ------ | -------------------- |
| GET    | /      | List categories      |
| POST   | /      | Create a category    |
| GET    | /:catId| Get a category       |
| PATCH  | /:catId| Update a category    |
| DELETE | /:catId| Delete a category    |

### Tax Periods (`/businesses/:id/tax-periods`)

| Method | Path      | Description               |
| ------ | --------- | ------------------------- |
| GET    | /         | List tax periods          |
| POST   | /         | Create a tax period       |
| GET    | /:periodId| Get a tax period          |
| PATCH  | /:periodId| Update / file a tax period|
| DELETE | /:periodId| Delete a tax period       |

### Inventory (`/businesses/:id/inventory`)

| Method | Path     | Description                  |
| ------ | -------- | ---------------------------- |
| GET    | /        | List inventory items         |
| POST   | /        | Create an inventory item     |
| GET    | /:itemId | Get an inventory item        |
| PATCH  | /:itemId | Update an inventory item     |
| DELETE | /:itemId | Delete an inventory item     |
| POST   | /:itemId/movements | Record stock movement |
| GET    | /:itemId/movements | List stock movements |

### VAT Invoices (`/businesses/:id/vat-invoices`)

| Method | Path       | Description              |
| ------ | ---------- | ------------------------ |
| GET    | /          | List VAT invoices        |
| POST   | /          | Create a VAT invoice     |
| GET    | /:invoiceId| Get a VAT invoice        |
| PATCH  | /:invoiceId| Update a VAT invoice     |
| DELETE | /:invoiceId| Delete a VAT invoice     |

### Users (`/businesses/:id/users`)

| Method | Path    | Description         |
| ------ | ------- | ------------------- |
| GET    | /       | List users          |
| POST   | /       | Create a user       |
| GET    | /:userId| Get a user          |
| PATCH  | /:userId| Update a user       |
| DELETE | /:userId| Deactivate a user   |

### E-Invoices (`/invoices`)

| Method | Path          | Description                    |
| ------ | ------------- | ------------------------------ |
| POST   | /             | Create & submit e-invoice      |
| GET    | /             | List e-invoices (paginated)    |
| GET    | /:id          | Get e-invoice + audit log      |
| POST   | /:id/status   | Sync status from GDT/provider  |
| DELETE | /:id          | Cancel an e-invoice            |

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
