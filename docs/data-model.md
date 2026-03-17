# Data Model

Database: PostgreSQL 15+. Schema managed by Prisma.

## Entity Relationship Overview

```
BusinessProfile (1)
  ├──(n) Account                 — Chart of accounts (debit/credit)
  ├──(n) TransactionCategory     — Revenue/expense categories
  ├──(n) Transaction             — Core ledger entries
  │        ├── debitAccount (Account)
  │        └── creditAccount (Account)
  ├──(n) InventoryItem
  │        └──(n) InventoryMovement ←→ Transaction (optional)
  ├──(n) TaxPeriod
  │        ├── VatRecord          — VAT calculation for the period
  │        └── PitRecord          — PIT calculation for the period
  ├──(n) VatInvoice               — Manual VAT invoices
  ├──(n) EInvoice                 — Electronic invoices (TT 78/2021)
  ├──(n) User                     — Business-scoped users
  ├──(n) Customer                 — CRM customers
  ├──(n) Supplier                 — CRM suppliers
  ├──(n) Employee                 — Payroll employees
  ├──(n) Location                 — Branches and warehouses
  ├──(n) Document                 — OCR-scanned receipts
  └──(n) ActivityLog              — Audit trail
```

---

## Core Entities

### BusinessProfile

One row per registered household business (HKD).

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| taxCode | String | Mã số thuế — unique, 10 digits |
| businessName | String | Tên hộ kinh doanh |
| ownerName | String | Tên chủ hộ |
| address | String | Địa chỉ kinh doanh |
| phone | String | |
| email | String? | |
| businessType | String | e.g. "Thương mại", "Dịch vụ" |
| vatMethod | VatMethod | `DIRECT` or `DEDUCTION` |
| defaultVatRate | Decimal | Default VAT % (e.g. 10) |
| establishedAt | DateTime | |

### Account

Chart of accounts. Used as debit/credit legs on transactions.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | FK → BusinessProfile |
| code | String | Account number (e.g. "111", "131") |
| name | String | Account name |
| type | AccountType | See enum below |
| parentId | String? | Parent account for hierarchy |
| isActive | Boolean | |

`AccountType` enum: `ASSET` | `LIABILITY` | `EQUITY` | `REVENUE` | `EXPENSE`

### Transaction

Core double-entry ledger. Each row is one journal entry.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | FK → BusinessProfile |
| type | TransactionType | `REVENUE` / `EXPENSE` / `TRANSFER` |
| amount | Decimal | VND amount |
| paymentMethod | PaymentMethod | `CASH` / `BANK_TRANSFER` / `OTHER` |
| description | String | |
| transactionDate | DateTime | |
| categoryId | String? | FK → TransactionCategory |
| debitAccountId | String | FK → Account |
| creditAccountId | String | FK → Account |
| vatAmount | Decimal? | Included VAT (GTGT) |
| vatRate | Decimal? | VAT rate applied |
| reference | String? | Invoice number or reference |
| inventoryMovementId | String? | FK → InventoryMovement (optional) |

`TransactionType` enum: `REVENUE` | `EXPENSE` | `TRANSFER`
`PaymentMethod` enum: `CASH` | `BANK_TRANSFER` | `OTHER`

### InventoryItem

Product catalog.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | FK → BusinessProfile |
| sku | String | Product code |
| name | String | Product name |
| unit | String | Unit of measure (cái, kg, lít…) |
| costPrice | Decimal | COGS per unit |
| salePrice | Decimal | Default selling price |
| stockQuantity | Decimal | Current stock (computed) |
| minStockLevel | Decimal? | Low-stock alert threshold |
| locationId | String? | FK → Location |

### InventoryMovement

Each stock in/out event.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| itemId | String | FK → InventoryItem |
| type | InventoryMovementType | See enum |
| quantity | Decimal | |
| unitCost | Decimal | Cost at time of movement |
| transactionId | String? | FK → Transaction |
| movementDate | DateTime | |
| notes | String? | |

`InventoryMovementType` enum: `PURCHASE` | `SALE` | `ADJUSTMENT` | `RETURN_IN` | `RETURN_OUT`

---

## Tax Entities

### TaxPeriod

One row per declared tax period per business.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | FK → BusinessProfile |
| periodType | TaxPeriodType | `MONTHLY` / `QUARTERLY` / `ANNUAL` |
| year | Int | |
| month | Int? | 1–12 (for monthly) |
| quarter | Int? | 1–4 (for quarterly) |
| status | TaxPeriodStatus | `OPEN` / `FILED` / `CLOSED` |
| dueDate | DateTime | Calculated filing deadline |
| filedAt | DateTime? | |

`TaxPeriodType` enum: `MONTHLY` | `QUARTERLY` | `ANNUAL`
`TaxPeriodStatus` enum: `OPEN` | `FILED` | `CLOSED`

### VatRecord

VAT calculation result for a period.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| taxPeriodId | String | FK → TaxPeriod (unique) |
| totalRevenue | Decimal | Gross revenue |
| taxableRevenue | Decimal | Revenue subject to VAT |
| vatOutput | Decimal | VAT collected on sales |
| vatInput | Decimal | VAT paid on purchases (deduction method) |
| vatPayable | Decimal | Net VAT due = output − input |
| vatMethod | VatMethod | Method applied |
| vatRate | Decimal | Rate used |

### PitRecord

PIT calculation result for a period.

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| taxPeriodId | String | FK → TaxPeriod (unique) |
| grossRevenue | Decimal | Total gross revenue |
| deductionRate | Decimal | Expense deduction % by business type |
| taxableIncome | Decimal | Gross − deductions |
| pitPayable | Decimal | PIT due (5% flat for HKD) |

---

## E-Invoice Entity

### EInvoice

Compliant with Thông tư 78/2021/TT-BTC (electronic invoicing mandate).

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | FK → BusinessProfile |
| invoiceNumber | String | System-assigned sequential number |
| invoiceSeries | String | e.g. "AA/26E" |
| customerId | String? | FK → Customer |
| issueDate | DateTime | |
| totalAmount | Decimal | Pre-tax total |
| vatAmount | Decimal | |
| grandTotal | Decimal | |
| providerStatus | String | Status from e-invoice provider |
| providerRef | String? | Provider-assigned reference |
| submittedAt | DateTime? | |
| cancelledAt | DateTime? | |
| xmlPayload | String? | Signed XML from provider |

---

## CRM Entities

### Customer

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| name | String | |
| taxCode | String? | Customer's tax code |
| phone | String? | |
| email | String? | |
| address | String? | |
| creditLimit | Decimal? | |
| currentDebt | Decimal | Outstanding balance |

### Supplier

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| name | String | |
| taxCode | String? | |
| phone | String? | |
| email | String? | |
| address | String? | |
| currentPayable | Decimal | Outstanding payable |

---

## Other Entities

### Employee (Payroll)

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| fullName | String | |
| nationalId | String | CCCD / CMND |
| taxCode | String? | Personal tax code |
| baseSalary | Decimal | |
| role | String | Job title |
| startDate | DateTime | |
| active | Boolean | |

### Location (Multi-branch)

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| name | String | Branch / warehouse name |
| address | String | |
| type | String | `BRANCH` / `WAREHOUSE` |
| isActive | Boolean | |

### Document (OCR)

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| filename | String | Uploaded filename |
| storagePath | String | File storage path |
| ocrStatus | String | `PENDING` / `PROCESSING` / `DONE` / `FAILED` |
| ocrResult | JSON? | Extracted fields |
| transactionId | String? | FK → Transaction (after confirmation) |
| uploadedAt | DateTime | |

### ActivityLog (Audit)

| Column | Type | Notes |
|---|---|---|
| id | cuid | PK |
| businessId | String | |
| userId | String? | Acting user |
| action | String | e.g. "CREATE_TRANSACTION" |
| entityType | String | e.g. "Transaction" |
| entityId | String | |
| before | JSON? | Previous state |
| after | JSON? | New state |
| timestamp | DateTime | |
