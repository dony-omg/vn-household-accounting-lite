# Frontend — VN Household Accounting Lite

React + TypeScript frontend for the Web Application MVP.

## Tech Stack

| Tool | Purpose |
|------|---------|
| [Vite](https://vite.dev/) | Build tool & dev server |
| [React 19](https://react.dev/) | UI library |
| [TypeScript](https://www.typescriptlang.org/) | Type safety (strict mode) |
| [React Router v7](https://reactrouter.com/) | Client-side routing |
| [ESLint](https://eslint.org/) | Linting |
| [Prettier](https://prettier.io/) | Code formatting |

## Project Structure

```
src/
  components/   # Reusable UI components (Layout, etc.)
  pages/        # Route-level page components
  hooks/        # Custom React hooks
  services/     # API and external service clients
  types/        # Shared TypeScript type definitions
```

## Getting Started

### Prerequisites

- Node.js 18+ (tested with v25)
- npm 10+

### Setup

```bash
# Install dependencies
npm install

# Copy env file and configure
cp .env.example .env

# Start dev server
npm run dev
```

The app will be available at `http://localhost:5173`.

### Build

```bash
npm run build
```

Output is in `dist/`.

### Lint

```bash
npm run lint
```

## Environment Variables

See `.env.example` for all available variables.

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_BASE_URL` | `http://localhost:3000` | Backend API base URL |
| `VITE_APP_TITLE` | `VN Household Accounting Lite` | App title shown in browser tab |
