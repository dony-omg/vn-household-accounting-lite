# VN Household Accounting Lite — Documentation

Project documentation index for **VN-Household-Accounting-Lite (HKD)** — a lightweight accounting system for Vietnamese household businesses, compliant with Circular 88/2021/TT-BTC.

## Contents

| Document | Description |
|---|---|
| [architecture.md](architecture.md) | System architecture, tech stack, module structure |
| [api.md](api.md) | REST API reference — all endpoints |
| [data-model.md](data-model.md) | Database schema and entity relationships |
| [setup.md](setup.md) | Local development and Docker setup |
| [tax-compliance.md](tax-compliance.md) | Vietnamese tax rules (VAT, PIT, Circular 88) |
| [phase2-roadmap.md](phase2-roadmap.md) | Phase 2 features and delivery timeline |

## Quick Start

```bash
# Backend
cd backend && npm install && npx prisma migrate dev && npm run dev

# Frontend
cd frontend && npm install && npm run dev

# Mobile (Expo)
cd frontend/mobile && npm install && npx expo start
```

## Project Overview

The system targets registered Vietnamese household businesses (hộ kinh doanh / HKD) and covers:

- **Revenue & expense tracking** with double-entry bookkeeping
- **Inventory management** with COGS tracking
- **Tax compliance** — VAT (GTGT) and PIT (TNCN) per Circular 88/2021/TT-BTC
- **E-invoice** integration (Thông tư 78/2021)
- **Banking integration** — bank statement import and reconciliation
- **Analytics & reporting** — financial dashboards and Excel/PDF export
- **CRM** — customer and supplier relationship management
- **Payroll** — employee management and salary calculation
- **OCR** — receipt capture and auto-entry
- **Multi-location** — branch and warehouse support
- **Mobile app** — React Native (Expo) cross-platform client

## Repository

`https://github.com/dony-omg/vn-household-accounting-lite`

```
├── backend/        Node.js / TypeScript / Prisma API server
├── frontend/       React / TypeScript web application
│   └── mobile/    React Native (Expo) mobile app
├── docs/           Project documentation (this folder)
├── PHASE2_ROADMAP.md
└── README.md
```
