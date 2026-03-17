# Development Setup

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 20 LTS |
| npm | 10+ |
| PostgreSQL | 15+ |
| Git | 2.x |
| Docker (optional) | 24+ |

---

## Option A — Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/dony-omg/vn-household-accounting-lite.git
cd vn-household-accounting-lite
```

### 2. Backend

```bash
cd backend

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env — set DATABASE_URL, JWT_SECRET, and any optional service keys

# Run database migrations
npx prisma migrate dev

# Seed initial data (optional)
npx prisma db seed

# Start development server (port 3000)
npm run dev
```

#### Required `.env` variables

```
DATABASE_URL=postgresql://user:password@localhost:5432/hkd_db
PORT=3000
JWT_SECRET=your-secret-here
```

#### Optional service variables

```
EINVOICE_PROVIDER_URL=https://...
EINVOICE_API_KEY=...
BANK_API_KEY=...
OCR_API_KEY=...
```

### 3. Frontend (Web)

```bash
cd frontend

# Install dependencies
npm install

# Start development server (port 5173)
npm run dev
```

The web app proxies API calls to `http://localhost:3000`.

### 4. Mobile App (Expo)

```bash
cd frontend/mobile

# Install dependencies
npm install

# Start Expo development server
npx expo start
```

See `frontend/mobile/SETUP.md` for full mobile environment details (iOS simulator, Android emulator, Expo Go).

---

## Option B — Docker Compose

```bash
cd backend

# Start all services (PostgreSQL + API server)
docker-compose up -d

# Run migrations inside the container
docker-compose exec api npx prisma migrate dev
```

The `docker-compose.yml` starts:
- `postgres` — PostgreSQL 15 on port 5432
- `api` — Backend API on port 3000

---

## Running Tests

```bash
# Backend unit + integration tests
cd backend && npm test

# Frontend unit tests
cd frontend && npm test

# Frontend E2E tests (Playwright)
cd frontend && npx playwright test
```

---

## Database GUI

Use [Prisma Studio](https://www.prisma.io/studio) to browse the database:

```bash
cd backend && npx prisma studio
# Opens at http://localhost:5555
```

---

## Common Issues

| Problem | Solution |
|---|---|
| `DATABASE_URL` connection refused | Ensure PostgreSQL is running. Check host, port, credentials. |
| Prisma migration drift | `npx prisma migrate reset` to reset and re-run all migrations. **Destroys data.** |
| Port 3000 in use | Change `PORT` in `.env` or kill the conflicting process. |
| Expo bundler fails | Run `npx expo start --clear` to clear the Metro cache. |
| JWT errors on API | Ensure `JWT_SECRET` matches between `.env` and any existing tokens. |
