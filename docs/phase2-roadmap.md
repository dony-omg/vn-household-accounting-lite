# Phase 2 Roadmap

Phase 2 expands the core HKD accounting system with 9 feature epics, building on the Phase 1 foundation (transactions, inventory, tax, reporting, user management).

> Full roadmap details: see `PHASE2_ROADMAP.md` at the project root.

---

## Epics Summary

| Epic | Priority | Target | Status |
|---|---|---|---|
| E-Invoice Integration | Critical | Q1 2026 | In development |
| Banking Integration | High | Q1 2026 | In development |
| Advanced Analytics | High | Q2 2026 | Planned |
| CRM & Debt Management | High | Q2 2026 | In development |
| Smart Alerts | Medium | Q2 2026 | Planned |
| Payroll Management | Medium | Q3 2026 | In development |
| OCR Receipt Capture | Medium | Q3 2026 | In development |
| Multi-Location | Medium | Q3 2026 | In development |
| Mobile App | Low-Medium | Q4 2026 | In development |

---

## Epic Details

### 1. E-Invoice Integration (Critical — Q1)

**Why critical**: Legal mandate under Thông tư 78/2021/TT-BTC. Non-compliance risks fines.

Features:
- E-invoice creation, signing, and submission to registered provider
- Sequential invoice series management
- Cancellation and replacement workflows
- Tax authority reporting (bảng kê)
- Buyer copy delivery (email/portal)

Backend: `src/controllers/invoice.controller.ts`, `src/services/invoice/`
Frontend: `EInvoicePage.tsx`

---

### 2. Banking Integration (High — Q1)

Features:
- Connect bank accounts (Vietcombank, VietinBank, BIDV, Techcombank, MB)
- Automatic bank statement import (CSV, OFX, MT940)
- Transaction matching and reconciliation
- Unreconciled items report

Backend: `src/controllers/bank.controller.ts`, `src/services/bank/`
Frontend: `BankingPage.tsx`

---

### 3. Advanced Analytics (High — Q2)

Features:
- Revenue trend charts (daily/weekly/monthly/quarterly)
- Expense breakdown by category and supplier
- Gross margin and profit analysis
- Cash flow forecasting
- Tax liability preview
- Dashboard KPI widgets

Backend: `src/controllers/analytics.controller.ts`, `src/services/analytics/`
Frontend: `AnalyticsPage.tsx`

---

### 4. CRM & Debt Management (High — Q2)

Features:
- Customer and supplier master data
- Outstanding debt tracking (receivables/payables)
- Debt aging report (30/60/90+ days)
- Payment reminders
- Purchase/sales history per contact

Backend: `src/controllers/crm.controller.ts`, `src/services/crm/`
Frontend: `CrmPage.tsx`

---

### 5. Smart Alerts & Notifications (Medium — Q2)

Features:
- Tax filing deadline reminders (configurable lead time)
- Low-stock alerts
- Overdue debt alerts
- Bank statement import failure alerts
- In-app notification center + email delivery

Backend: `src/controllers/notifications.controller.ts`, `src/services/notifications/`
Frontend: `NotificationsPage.tsx`

---

### 6. Payroll Management (Medium — Q3)

Features:
- Employee registry (CCCD, personal tax code, role, salary)
- Monthly payroll run with PIT withholding
- Social insurance (BHXH) and health insurance (BHYT) calculation
- Payslip generation (PDF)
- Payroll journal entry auto-creation

Backend: `src/controllers/payroll.controller.ts`, `src/services/payroll/`
Frontend: `PayrollPage.tsx`

---

### 7. OCR Receipt Capture (Medium — Q3)

Features:
- Camera/gallery upload of receipts and invoices
- OCR extraction of amount, date, supplier, VAT
- One-tap confirm to create transaction from OCR result
- Document storage and search

Backend: `src/controllers/ocr.controller.ts`, `src/services/ocr/`
Frontend: `ReceiptCapturePage.tsx`

---

### 8. Multi-Location Support (Medium — Q3)

Features:
- Branch and warehouse registry
- Per-location inventory tracking
- Inter-location stock transfers
- Location-level P&L reporting
- Consolidated business-level reports

Backend: `src/controllers/location.controller.ts`
Frontend: `LocationsPage.tsx`

---

### 9. Mobile App (Low-Medium — Q4)

Cross-platform React Native (Expo) app targeting Android and iOS.

Features:
- Transaction entry on-the-go
- Receipt capture with device camera
- Dashboard KPIs
- Push notifications for alerts
- Offline mode with sync

Location: `frontend/mobile/`
Stack: Expo SDK 52, React Native, EAS Build

---

## Phase 1 Completed Features

- Business profile setup
- Chart of accounts
- Revenue and expense transaction entry
- Inventory management
- VAT and PIT tax calculation
- Tax period management
- VAT invoice registry
- Financial reporting (P&L, cash flow)
- User management and access control
- Responsive web UI
