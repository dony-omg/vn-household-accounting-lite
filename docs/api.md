# REST API Reference

Base URL: `http://localhost:3000/api`

All endpoints return JSON. Authenticated endpoints require `Authorization: Bearer <token>`.

---

## Health

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Server health check |

---

## Businesses

All other resources are nested under a business.

| Method | Path | Description |
|---|---|---|
| GET | `/businesses` | List all businesses |
| POST | `/businesses` | Create a business profile |
| GET | `/businesses/:businessId` | Get business by ID |
| PATCH | `/businesses/:businessId` | Update business profile |

### Business Profile Fields

```json
{
  "taxCode": "0123456789",
  "businessName": "Hộ Kinh Doanh Nguyễn Văn A",
  "ownerName": "Nguyễn Văn A",
  "address": "123 Đường Lê Lợi, Quận 1, TP.HCM",
  "phone": "0901234567",
  "email": "contact@example.com",
  "businessType": "Thương mại",
  "vatMethod": "DIRECT",
  "defaultVatRate": 10
}
```

---

## Transactions

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/transactions` | List transactions |
| POST | `/businesses/:businessId/transactions` | Create transaction |
| GET | `/businesses/:businessId/transactions/:id` | Get transaction |
| PATCH | `/businesses/:businessId/transactions/:id` | Update transaction |
| DELETE | `/businesses/:businessId/transactions/:id` | Delete transaction |

### Transaction Fields

```json
{
  "type": "REVENUE",
  "amount": 1500000,
  "paymentMethod": "CASH",
  "description": "Bán hàng ngày 17/03",
  "transactionDate": "2026-03-17",
  "categoryId": "...",
  "debitAccountId": "...",
  "creditAccountId": "..."
}
```

`type` enum: `REVENUE` | `EXPENSE` | `TRANSFER`
`paymentMethod` enum: `CASH` | `BANK_TRANSFER` | `OTHER`

---

## Transaction Categories

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/categories` | List categories |
| POST | `/businesses/:businessId/categories` | Create category |
| PATCH | `/businesses/:businessId/categories/:id` | Update category |
| DELETE | `/businesses/:businessId/categories/:id` | Delete category |

---

## Inventory

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/inventory` | List inventory items |
| POST | `/businesses/:businessId/inventory` | Create inventory item |
| GET | `/businesses/:businessId/inventory/:id` | Get item |
| PATCH | `/businesses/:businessId/inventory/:id` | Update item |
| POST | `/businesses/:businessId/inventory/:id/movements` | Record movement (purchase/sale/adjustment) |
| GET | `/businesses/:businessId/inventory/:id/movements` | List movements |

`movementType` enum: `PURCHASE` | `SALE` | `ADJUSTMENT` | `RETURN_IN` | `RETURN_OUT`

---

## VAT Invoices

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/vat-invoices` | List VAT invoices |
| POST | `/businesses/:businessId/vat-invoices` | Create VAT invoice |
| GET | `/businesses/:businessId/vat-invoices/:id` | Get invoice |
| PATCH | `/businesses/:businessId/vat-invoices/:id` | Update invoice |

---

## E-Invoices (Thông tư 78/2021)

| Method | Path | Description |
|---|---|---|
| GET | `/invoices` | List e-invoices |
| POST | `/invoices` | Create and submit e-invoice |
| GET | `/invoices/:id` | Get e-invoice |
| PATCH | `/invoices/:id` | Update e-invoice |
| POST | `/invoices/:id/submit` | Submit to provider |
| POST | `/invoices/:id/cancel` | Cancel invoice |

---

## Tax Periods

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/tax-periods` | List tax periods |
| POST | `/businesses/:businessId/tax-periods` | Create tax period |
| GET | `/businesses/:businessId/tax-periods/:id` | Get period with VAT/PIT records |
| POST | `/businesses/:businessId/tax-periods/:id/calculate` | Recalculate VAT + PIT |
| PATCH | `/businesses/:businessId/tax-periods/:id` | Update status (OPEN → FILED → CLOSED) |

`periodType` enum: `MONTHLY` | `QUARTERLY` | `ANNUAL`
`status` enum: `OPEN` | `FILED` | `CLOSED`

---

## Banking

| Method | Path | Description |
|---|---|---|
| GET | `/banks` | List connected bank accounts |
| POST | `/banks` | Connect bank account |
| GET | `/banks/:id/statements` | List bank statements |
| POST | `/banks/:id/statements/import` | Import statement (CSV/OFX) |
| GET | `/reconciliation` | List reconciliation entries |
| POST | `/reconciliation/:id/match` | Match statement line to transaction |
| POST | `/reconciliation/:id/create-transaction` | Auto-create transaction from statement line |

---

## Analytics

| Method | Path | Description |
|---|---|---|
| GET | `/analytics/revenue` | Revenue trend by period |
| GET | `/analytics/expenses` | Expense breakdown by category |
| GET | `/analytics/profit-loss` | P&L summary |
| GET | `/analytics/cash-flow` | Cash flow report |
| GET | `/analytics/tax-summary` | VAT and PIT summary |

Query params: `businessId`, `from` (ISO date), `to` (ISO date), `groupBy` (`day`|`week`|`month`|`quarter`)

---

## CRM — Customers & Suppliers

| Method | Path | Description |
|---|---|---|
| GET | `/crm/customers` | List customers |
| POST | `/crm/customers` | Create customer |
| GET | `/crm/customers/:id` | Get customer + debt summary |
| PATCH | `/crm/customers/:id` | Update customer |
| GET | `/crm/suppliers` | List suppliers |
| POST | `/crm/suppliers` | Create supplier |
| GET | `/crm/suppliers/:id` | Get supplier |
| PATCH | `/crm/suppliers/:id` | Update supplier |
| GET | `/crm/debts` | Debt aging report |

---

## Payroll

| Method | Path | Description |
|---|---|---|
| GET | `/payroll/employees` | List employees |
| POST | `/payroll/employees` | Create employee |
| GET | `/payroll/employees/:id` | Get employee |
| PATCH | `/payroll/employees/:id` | Update employee |
| POST | `/payroll/run` | Run payroll for a period |
| GET | `/payroll/runs` | List payroll runs |
| GET | `/payroll/runs/:id` | Get payroll run detail |

---

## OCR / Receipt Capture

| Method | Path | Description |
|---|---|---|
| POST | `/ocr/upload` | Upload receipt image for OCR |
| GET | `/ocr/:jobId` | Get OCR job result |
| POST | `/ocr/:jobId/confirm` | Confirm and create transaction from OCR result |

Also available under `/documents` (same router).

---

## Multi-Location

| Method | Path | Description |
|---|---|---|
| GET | `/locations` | List branches/warehouses |
| POST | `/locations` | Create location |
| GET | `/locations/:id` | Get location |
| PATCH | `/locations/:id` | Update location |
| GET | `/locations/:id/inventory` | Inventory at this location |
| POST | `/locations/:id/transfers` | Transfer inventory between locations |

---

## Notifications

| Method | Path | Description |
|---|---|---|
| GET | `/notifications` | List notifications |
| PATCH | `/notifications/:id/read` | Mark as read |
| POST | `/notifications/settings` | Update notification preferences |

---

## Users

| Method | Path | Description |
|---|---|---|
| GET | `/businesses/:businessId/users` | List users for business |
| POST | `/businesses/:businessId/users` | Invite user |
| PATCH | `/businesses/:businessId/users/:id` | Update user role/status |
| DELETE | `/businesses/:businessId/users/:id` | Remove user |

---

## Error Responses

```json
{
  "error": "VALIDATION_ERROR",
  "message": "taxCode must be 10 digits",
  "details": { "field": "taxCode" }
}
```

Common HTTP status codes:
- `200` — OK
- `201` — Created
- `400` — Validation error
- `401` — Unauthorized
- `403` — Forbidden
- `404` — Not found
- `409` — Conflict
- `500` — Internal server error
