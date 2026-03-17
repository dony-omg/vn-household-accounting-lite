# Vietnamese Tax Compliance

This document explains how the system implements Vietnamese tax rules for household businesses (hộ kinh doanh / HKD) under **Circular 88/2021/TT-BTC** and related regulations.

---

## Regulatory Framework

| Regulation | Description |
|---|---|
| Circular 88/2021/TT-BTC | Tax administration for household businesses — primary compliance reference |
| Circular 78/2021/TT-BTC | Electronic invoice (e-invoice) requirements |
| Circular 40/2021/TT-BTC | VAT and PIT obligations for household businesses |
| Law on Tax Administration 38/2019/QH14 | Overarching tax administration law |

---

## Tax Types

### VAT (GTGT — Giá trị gia tăng)

Two calculation methods apply to HKD:

#### 1. Direct Method (Phương pháp trực tiếp)

Most common for small HKDs.

```
VAT Payable = Revenue × VAT Rate
```

Default rate: **10%** (standard goods/services)
Reduced rates: 5% (essential goods), 0% (exports)

The system stores `vatMethod = DIRECT` on `BusinessProfile` and applies `defaultVatRate` when creating invoices.

#### 2. Deduction Method (Phương pháp khấu trừ)

For larger HKDs with full input VAT records.

```
VAT Payable = Output VAT − Input VAT
```

Output VAT = VAT collected on sales
Input VAT = VAT paid on purchases (requires valid VAT invoices)

The system tracks input VAT on purchase transactions and output VAT on sales transactions, aggregated in `VatRecord` per `TaxPeriod`.

---

### PIT (TNCN — Thu nhập cá nhân)

Household businesses pay PIT on business income, not a separate salary.

```
Taxable Income = Gross Revenue − Deductible Expenses
PIT Payable    = Taxable Income × 5%
```

**Deductible expense rate by business type** (Biểu thuế khoán):

| Business Type | Deduction Rate |
|---|---|
| Distribution / Trading (Thương mại) | 1% |
| Production / Construction (Sản xuất, xây dựng) | 3% |
| Transportation (Vận tải) | 2% |
| Services / Other (Dịch vụ, khác) | 5% |

The `PitRecord` stores `deductionRate` (set from `BusinessProfile.businessType`) and computes `pitPayable` automatically when a tax period is calculated.

---

## Tax Period Management

Tax periods are tracked in the `TaxPeriod` entity.

| Period Type | Who Files | Deadline |
|---|---|---|
| Monthly (Hàng tháng) | Revenue > 50M VND/month | 20th of following month |
| Quarterly (Hàng quý) | Revenue 10–50M VND/month | Last day of month following quarter |
| Annual (Hàng năm) | Revenue < 10M VND/month or lump-sum (khoán) | 15 December |

The `taxCalendar.ts` service calculates `dueDate` automatically when a period is created.

### Period Lifecycle

```
OPEN → FILED → CLOSED
```

- **OPEN**: Current period, transactions still being added.
- **FILED**: Tax declaration submitted to the tax authority. Transactions should not change.
- **CLOSED**: Period fully settled and locked.

---

## E-Invoice Compliance (Thông tư 78/2021)

From 1 July 2022, all businesses — including HKDs — must issue electronic invoices.

Key requirements implemented:
- Sequential invoice numbering per series (e.g., `AA/26E`)
- Digital signature via registered e-invoice provider
- XML payload stored in `EInvoice.xmlPayload`
- Cancellation workflow with provider notification
- Invoice must be issued at point of sale or within 24 hours

The system integrates with a configurable e-invoice provider via `EINVOICE_PROVIDER_URL` / `EINVOICE_API_KEY`.

---

## Accounting Period

The Vietnamese fiscal year follows the calendar year: **1 January – 31 December**.

---

## Tax Calculation Engine

`backend/src/services/taxCalculation.ts` — stateless, pure functions:

```typescript
calculateVat(revenue, vatRate, method)   // Returns vatPayable
calculatePit(revenue, businessType)      // Returns pitPayable
```

`backend/src/services/taxCalendar.ts` — deadline calculation:

```typescript
getDueDate(periodType, year, month?, quarter?)  // Returns Date
```

These services have no database dependencies and are fully unit-tested.

---

## Chart of Accounts

The system uses a Vietnamese chart of accounts aligned with Circular 88:

| Code Range | Type | Description |
|---|---|---|
| 1xx | ASSET | Cash, receivables, inventory |
| 2xx | ASSET | Fixed assets |
| 3xx | LIABILITY | Payables, tax payable |
| 4xx | EQUITY | Owner's equity |
| 5xx | REVENUE | Revenue accounts |
| 6xx | EXPENSE | Cost of goods, operating expenses |
| 7xx | REVENUE | Other income |
| 8xx | EXPENSE | Other expenses |

Each transaction requires a debit account and a credit account, enforcing double-entry bookkeeping.

---

## Audit Trail

All create/update/delete operations on financial entities are recorded in `ActivityLog` with `before` and `after` JSON snapshots. This supports tax authority audits and internal review.
