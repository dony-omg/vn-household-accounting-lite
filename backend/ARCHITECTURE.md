# VN-Household-Accounting-Lite — System Architecture & Database Schema

> Compliant with Vietnamese Circular 88/2021/TT-BTC for Household Businesses (HKD)

---

## System Overview

A lightweight accounting backend for Vietnamese household businesses (HKD). The system handles:

- Revenue and expense tracking with double-entry bookkeeping
- Inventory management with cost-of-goods tracking
- VAT (GTGT) calculation supporting both direct and deduction methods
- PIT (TNCN) calculation based on business-type expense deduction rates
- Tax period management (monthly, quarterly, annual)

### Technology Stack

| Layer       | Technology                      |
|-------------|----------------------------------|
| Runtime     | Node.js 20 LTS                   |
| Framework   | Express 4 + TypeScript           |
| ORM         | Prisma 5                        |
| Database    | PostgreSQL 15+                   |
| Validation  | Zod (request schemas)            |
| Tests       | Vitest + Supertest               |

### Module Boundaries

```
src/
├── config/          # Environment config, constants
├── controllers/     # Route handlers (thin, delegate to services)
├── services/        # Business logic
│   ├── businessProfile.service.ts
│   ├── account.service.ts
│   ├── transaction.service.ts
│   ├── inventory.service.ts
│   └── tax.service.ts
├── models/          # Prisma client re-exports, domain types
├── routes/          # Express router declarations
├── middleware/      # Auth, error handling, logging
└── tests/           # Unit + integration tests
```

---

## Database Schema

### Entity Relationship Overview

```
BusinessProfile (1)
    ├──(n) Account             — Chart of accounts
    ├──(n) TransactionCategory — Revenue/expense categories
    ├──(n) Transaction         — Core ledger entries (debit/credit accounts)
    ├──(n) InventoryItem
    │        └──(n) InventoryMovement ←→ Transaction (optional link)
    └──(n) TaxPeriod
             ├──(1) VatRecord
             └──(1) PitRecord
```

---

### Entity Models

#### BusinessProfile

One row per registered household business.

| Column           | Type      | Notes                                     |
|------------------|-----------|-------------------------------------------|
| id               | cuid      | PK                                        |
| taxCode          | String    | Mã số thuế — unique, 10 digits            |
| businessName     | String    | Tên hộ kinh doanh                         |
| ownerName        | String    | Tên chủ hộ                               |
| address          | String    | Địa chỉ kinh doanh                        |
| phone            | String    |                                           |
| email            | String?   |                                           |
| businessType     | String    | e.g., "Thương mại", "Dịch vụ"             |
| vatMethod        | VatMethod | DIRECT or DEDUCTION (default: DIRECT)     |
| defaultVatRate   | Decimal   | Default VAT % (typically 10%)            |
| establishedAt    | DateTime  |                                           |

**Rationale:** The `vatMethod` field determines which VAT calculation logic applies globally. Vietnamese HKDs using the direct method (phương pháp trực tiếp) compute VAT as `revenue × rate`, while the deduction method (khấu trừ) offsets input VAT.

---

#### Account (Chart of Accounts)

Simplified account chart per Circular 88/2021/TT-BTC.

| Column           | Type        | Notes                                       |
|------------------|-------------|---------------------------------------------|
| id               | cuid        | PK                                          |
| businessProfileId| String      | FK → BusinessProfile                        |
| code             | String      | Mã TK (e.g., "111", "131", "511")           |
| name             | String      | Tên tài khoản                               |
| type             | AccountType | ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE  |
| parentId         | String?     | Self-referential for sub-accounts           |
| balance          | Decimal     | Running balance                             |
| isActive         | Boolean     |                                             |

**Common accounts (pre-seeded):**

| Code | Name                      | Type      |
|------|---------------------------|-----------|
| 111  | Tiền mặt                  | ASSET     |
| 112  | Tiền gửi ngân hàng        | ASSET     |
| 131  | Phải thu khách hàng       | ASSET     |
| 156  | Hàng hóa                  | ASSET     |
| 331  | Phải trả người bán        | LIABILITY |
| 511  | Doanh thu bán hàng        | REVENUE   |
| 632  | Giá vốn hàng bán          | EXPENSE   |
| 641  | Chi phí bán hàng          | EXPENSE   |
| 642  | Chi phí quản lý           | EXPENSE   |

---

#### TransactionCategory

User-defined categories for labeling transactions.

| Column           | Type            | Notes                          |
|------------------|-----------------|--------------------------------|
| id               | cuid            | PK                             |
| businessProfileId| String          | FK → BusinessProfile           |
| name             | String          | e.g., "Bán hàng hóa", "Điện nước" |
| type             | TransactionType | REVENUE, EXPENSE, TRANSFER     |

---

#### Transaction

Core double-entry ledger. Each row is one financial event.

| Column           | Type            | Notes                                              |
|------------------|-----------------|----------------------------------------------------|
| id               | cuid            | PK                                                 |
| businessProfileId| String          | FK → BusinessProfile                               |
| type             | TransactionType | REVENUE, EXPENSE, TRANSFER                         |
| categoryId       | String          | FK → TransactionCategory                           |
| debitAccountId   | String          | FK → Account (tài khoản Nợ)                        |
| creditAccountId  | String          | FK → Account (tài khoản Có)                        |
| amount           | Decimal         | Pre-tax amount                                     |
| vatRate          | Decimal         | VAT % applied                                      |
| vatAmount        | Decimal         | amount × vatRate / 100                             |
| totalAmount      | Decimal         | amount + vatAmount                                 |
| date             | DateTime        | Ngày phát sinh                                     |
| description      | String          | Nội dung                                           |
| reference        | String?         | Số hóa đơn / chứng từ                              |
| paymentMethod    | PaymentMethod   | CASH, BANK_TRANSFER, OTHER                         |
| taxPeriodId      | String?         | FK → TaxPeriod (auto-assigned on creation)         |

**Rationale:** The double-entry model (`debitAccountId`/`creditAccountId`) enables proper balance sheet integrity. `taxPeriodId` allows grouping transactions for tax reporting without duplicating data.

---

#### InventoryItem

Product/goods catalog.

| Column           | Type     | Notes                              |
|------------------|----------|------------------------------------|
| id               | cuid     | PK                                 |
| businessProfileId| String   | FK → BusinessProfile               |
| code             | String   | Mã hàng hóa (unique per business)  |
| name             | String   | Tên hàng hóa                       |
| unit             | String   | Đơn vị tính (cái, kg, lít...)      |
| costPrice        | Decimal  | Giá vốn                            |
| sellingPrice     | Decimal  | Giá bán                            |
| currentStock     | Decimal  | Tồn kho hiện tại (updated by movements) |
| minimumStock     | Decimal? | Alert threshold                    |
| vatRate          | Decimal? | Item-specific VAT (overrides default) |

---

#### InventoryMovement

Immutable stock movement log. `currentStock` on `InventoryItem` is derived from these.

| Column         | Type                  | Notes                              |
|----------------|-----------------------|------------------------------------|
| id             | cuid                  | PK                                 |
| inventoryItemId| String                | FK → InventoryItem                 |
| transactionId  | String?               | FK → Transaction (financial link)  |
| type           | InventoryMovementType | PURCHASE, SALE, ADJUSTMENT, etc.   |
| quantity       | Decimal               | Signed quantity                    |
| unitCost       | Decimal               | Cost per unit at time of movement  |
| totalCost      | Decimal               | quantity × unitCost                |
| stockBefore    | Decimal               | Snapshot before movement           |
| stockAfter     | Decimal               | Snapshot after movement            |
| reference      | String?               | Phiếu nhập/xuất kho number         |
| date           | DateTime              |                                    |

**Rationale:** `stockBefore`/`stockAfter` snapshots enable audit trails and balance verification without replaying all events.

---

#### TaxPeriod

Groups transactions for a specific reporting window.

| Column           | Type           | Notes                                    |
|------------------|----------------|------------------------------------------|
| id               | cuid           | PK                                       |
| businessProfileId| String         | FK → BusinessProfile                     |
| type             | TaxPeriodType  | MONTHLY, QUARTERLY, ANNUAL               |
| year             | Int            |                                          |
| quarter          | Int?           | 1-4 (quarterly only)                     |
| month            | Int?           | 1-12 (monthly only)                      |
| startDate        | DateTime       |                                          |
| endDate          | DateTime       |                                          |
| status           | TaxPeriodStatus| OPEN → FILED → CLOSED                    |
| totalRevenue     | Decimal        | Aggregated from transactions             |
| totalExpense     | Decimal        | Aggregated from transactions             |
| netIncome        | Decimal        | totalRevenue - totalExpense              |

**Unique constraint:** `(businessProfileId, type, year, quarter, month)` — prevents duplicate periods.

---

#### VatRecord (Tờ khai thuế GTGT)

| Column           | Type      | Notes                                           |
|------------------|-----------|-------------------------------------------------|
| taxPeriodId      | String    | FK → TaxPeriod (unique — one VAT return/period) |
| method           | VatMethod | DIRECT or DEDUCTION                             |
| totalRevenue     | Decimal   | Tổng doanh thu trong kỳ                         |
| taxableRevenue   | Decimal   | Doanh thu chịu thuế GTGT                        |
| vatRate          | Decimal   | Thuế suất (%)                                   |
| vatAmount        | Decimal   | Số thuế GTGT phát sinh                          |
| inputVatAmount   | Decimal   | Thuế đầu vào (deduction method)                 |
| payableVatAmount | Decimal   | Số thuế phải nộp = vatAmount − inputVatAmount   |
| dueDate          | DateTime  |                                                 |
| filedAt          | DateTime? | Null until submitted                            |

---

#### PitRecord (Tờ khai thuế TNCN)

| Column               | Type      | Notes                                              |
|----------------------|-----------|----------------------------------------------------|
| taxPeriodId          | String    | FK → TaxPeriod (unique — one PIT return/period)    |
| grossRevenue         | Decimal   | Tổng doanh thu                                     |
| expenseDeductionRate | Decimal   | Tỷ lệ chi phí theo ngành nghề (%)                  |
| deductibleExpenses   | Decimal   | grossRevenue × expenseDeductionRate / 100          |
| taxableIncome        | Decimal   | grossRevenue - deductibleExpenses                  |
| pitRate              | Decimal   | Thuế suất TNCN (%)                                 |
| pitAmount            | Decimal   | taxableIncome × pitRate / 100                      |
| dueDate              | DateTime  |                                                    |
| filedAt              | DateTime? |                                                    |

**Rationale:** Vietnamese HKD PIT uses a flat-rate expense deduction based on industry type (Thông tư 40/2021/TT-BTC): trading 25%, services 40%, manufacturing 30%, mixed 30%. The `expenseDeductionRate` is stored per record to allow historical accuracy if rates change.

---

## Key Design Decisions

1. **Double-entry bookkeeping on Transaction**: Each transaction has explicit debit/credit account references, maintaining accounting integrity and enabling proper balance sheet generation.

2. **Decimal precision**: All monetary values use `Decimal(18, 2)` and quantities use `Decimal(18, 3)` to avoid floating-point errors in financial calculations.

3. **Immutable inventory movements with snapshots**: Rather than a mutable stock counter alone, every movement records `stockBefore`/`stockAfter`. This gives a full audit trail and lets us verify current stock by checking the last movement.

4. **TaxPeriod as a grouping entity**: Transactions link to a TaxPeriod, and VatRecord/PitRecord aggregate period-level tax computations. This cleanly separates the transactional ledger from tax declaration logic.

5. **Per-business chart of accounts**: Each `BusinessProfile` owns its accounts, allowing customization while a seed script can populate standard Circular 88 accounts automatically.

6. **Soft deletes via `isActive`**: Accounts and inventory items use `isActive` rather than hard deletes to preserve historical transaction references.
