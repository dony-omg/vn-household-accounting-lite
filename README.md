# VN Household Accounting Lite

A lightweight accounting software designed for Vietnamese household businesses (HKD). The system automates revenue and expense tracking, inventory management, and tax compliance in accordance with **Circular 88/2021/TT-BTC**.

## Structure

```
├── backend/    # Node.js/TypeScript API server with Prisma ORM
└── frontend/   # React/TypeScript web application
```

## Features

- **Core Transaction Entry** — revenue and expense tracking
- **Business Setup & Configuration** — business profile and chart of accounts
- **Inventory Management** — product catalog and stock tracking
- **Tax Compliance** — VAT and PIT calculations per Circular 88/2021/TT-BTC
- **Reporting & Export** — financial reports with Excel/PDF export
- **User Management & Access Control** — role-based permissions
- **Mobile UX** — responsive design with offline support

## Getting Started

### Backend

```bash
cd backend
npm install
npx prisma migrate dev
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## License

Private — Vietnamese household business use.
