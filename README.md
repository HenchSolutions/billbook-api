# BillBook API - Production-Ready SaaS Backend

A comprehensive, multi-tenant billing and invoicing SaaS platform built with **Bun**, **Express.js**, **TypeScript**, **PostgreSQL**, and **Drizzle ORM**.

## 🚀 Features

- **Multi-tenant Architecture** - Every record scoped by `business_id`
- **Authentication & Authorization** - JWT access + refresh tokens with role-based access control
- **Refresh Token Rotation** - DB-stored hashed tokens, one active per user, automatic rotation on refresh
- **Invoicing Engine** - Draft/Final state management, atomic transactions, immutable finalized invoices
- **Decimal-Safe Money** - All money fields are strings; arithmetic uses integer-scaled utility (`src/utils/money.ts`) to prevent float precision loss
- **Accounting Core (Party Ledger)** - Immutable, append-only party ledger with deterministic running balances (invoice debits, payment credits, credit note credits)
- **Advance / On-Account Payments** - Record payments without invoice linkage; reflected in party balances (negative balance = advance)
- **Party Statements (JSON + PDF)** - Generate ledger-based party statements; PDFs uploaded to Supabase Storage with signed URLs (graceful fallback if unconfigured)
- **Invoice Communications** - Idempotent per-day tracking for "mark sent" and "mark reminder" actions (no actual messaging logic)
- **Inventory System** - Append-only stock ledger, automatic stock tracking
- **GST/Tax Engine** - CGST/SGST/IGST calculation based on state, HSN/SAC codes
- **Comprehensive Reporting** - Sales, GST, stock, and party outstanding reports with CSV export (max 12-month date range)
- **Subscription Management** - Plan-based limits, usage tracking
- **Credit Notes** - Issue credit notes against finalized invoices with inventory safety checks
- **Invoice PDF** - Server-side PDF generation via `@react-pdf/renderer` with signed download URLs via Supabase Storage (graceful fallback if unconfigured)
- **₹ Currency Rendering** - PDFs embed a Unicode-capable font so the rupee symbol renders correctly across viewers
- **Multi-page Invoices** - Large item lists automatically flow to page 2/3+ with repeating table headers
- **HSN/SAC in PDFs** - Line items include HSN/SAC codes when present on the product/service
- **Idempotency** - `Idempotency-Key` header support on write endpoints; **required** for invoice finalization
- **Audit Logging** - Track all critical actions with actor role (OWNER-only access)
- **Stock Adjustment Guardrails** - OWNER-only, reason required, ±10,000 max per operation, before/after quantities in audit
- **Soft Deletes** - Invoices are cancelled (not hard-deleted), parties/products/credit notes support `deletedAt`
- **Rate Limiting** - Global (100 req/15 min) + auth endpoints (50 req/15 min)
- **CORS Protection** - Configurable allowed origins
- **Supabase Storage** - Optional file storage for invoice PDFs with signed URL generation
- **Production-Ready** - Strong typing, validation, error handling, Swagger/OpenAPI docs

## 📋 Tech Stack

- **Runtime**: Bun 1.0+
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: JSON Web Tokens (JWT)
- **Validation**: Zod
- **Password**: bcryptjs
- **Storage**: Supabase Storage (optional)
- **API Docs**: Swagger UI (OpenAPI 3.0.3)

## 🏗️ Project Structure

```
billbook-api/
├── src/
│   ├── server.ts                # Server startup & lifecycle
│   ├── app.ts                   # Express app configuration
│   ├── config.ts                # Environment configuration
│   ├── routers.ts               # Route aggregation
│   ├── swagger.ts               # OpenAPI/Swagger definition
│   ├── constants/               # Application constants
│   │   ├── errors.ts            # ApiError class & ErrorCode enum
│   │   └── index.ts
│   ├── interfaces/              # Domain model interfaces
│   │   ├── auth.interface.ts
│   │   ├── invoice.interface.ts
│   │   └── index.ts
│   ├── dtos/                    # Data Transfer Objects & response mappers
│   │   ├── audit.dto.ts
│   │   ├── auth.dto.ts
│   │   ├── business.dto.ts
│   │   ├── common.dto.ts
│   │   ├── creditnote.dto.ts
│   │   ├── inventory.dto.ts
│   │   ├── invoice.dto.ts
│   │   ├── party.dto.ts
│   │   ├── reporting.dto.ts
│   │   ├── subscription.dto.ts
│   │   ├── tax.dto.ts
│   │   └── index.ts
│   ├── db/
│   │   ├── client.ts            # Drizzle client & connection pool
│   │   ├── migrate.ts           # Migration runner
│   │   └── schema/              # Database schemas
│   ├── middleware/
│   │   ├── auth.ts              # JWT auth + authorizeRole + enforceBusinessScope
│   │   ├── error.ts             # Error handling
│   │   ├── idempotency.ts       # Idempotency-Key guard (DB-backed, 24h TTL)
│   │   └── rateLimit.ts         # Rate limiting (global + per-route)
│   ├── utils/
│   │   ├── base-repository.ts   # Generic CRUD repository (defaultScope, transactions)
│   │   ├── jwt.ts               # JWT utilities
│   │   ├── hash.ts              # Password hashing + SHA-256 token hashing
│   │   ├── invoice-pdf.ts        # Invoice PDF renderer (React-PDF)
│   ├── assets/
│   │   └── fonts/                # Embedded PDF fonts (see OFL/Apache license files inside)
│   │   ├── money.ts             # Decimal-safe money arithmetic (integer-scaled)
│   │   ├── request.helpers.ts   # Request context helpers (getUserId, getBusinessId)
│   │   ├── response.helper.ts   # Response formatting
│   │   ├── storage.ts           # Supabase Storage (upload, signed URL, delete)
│   │   └── validation.ts        # Centralized Zod schemas
│   └── modules/                 # Each module: routes → controller → service → repository
│       ├── auth/                # User signup, login, logout, refresh
│       ├── business/            # Business profile, settings, dashboard
│       ├── invoice/             # Invoice CRUD, finalization, payments
│       ├── inventory/           # Products, stock management
│       ├── parties/             # Customers, suppliers
│       ├── creditnotes/         # Credit notes for finalized invoices
│       ├── tax/                 # GST calculations, tax reports
│       ├── reporting/           # Sales, outstanding, product reports
│       ├── subscription/        # Plans, subscriptions, limits
│       └── audit/               # Audit logging (OWNER only)
├── drizzle/                     # SQL migrations & snapshots
├── package.json
├── tsconfig.json
├── drizzle.config.ts
├── docker-compose.yml
├── Dockerfile
└── README.md
```

## 📦 Installation

### Prerequisites

- Bun 1.0+ ([install](https://bun.sh))
- PostgreSQL 13+ (via Docker recommended)
- Node.js 18+ (for development)

### Setup Steps

1. **Clone and navigate to directory**

   ```bash
   cd billbook-api
   ```

2. **Install dependencies**

   ```bash
   bun install
   ```

3. **Start PostgreSQL** (using Docker)

   ```bash
   docker-compose up -d
   ```

4. **Create `.env` file**

   ```bash
   cp .env.example .env
   ```

5. **Configure environment variables**

   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/billbook
   JWT_SECRET=your-secret-key-at-least-32-characters-long
   JWT_REFRESH_SECRET=your-refresh-secret-at-least-32-characters
   JWT_EXPIRY=30m
   JWT_REFRESH_EXPIRY=7d
   ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
   PORT=3000
   NODE_ENV=development
   ```

# Email/OTP (optional)

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
SMTP_SECURE=false
MAIL_FROM_ADDRESS=noreply@billbook.app
APP_URL=http://localhost:3000

```

# Optional — Supabase Storage for invoice PDFs + party statement PDFs

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
SUPABASE_STORAGE_BUCKET=invoices

```

6. **Push database schema**

```bash
bun run db:push
```

7. **Start development server**
   ```bash
   bun run dev
   ```

The server will start on `http://localhost:3000` (or the `PORT` from your `.env`).

**API Documentation (Swagger UI):** `http://localhost:3000/api/docs`

## 🔑 Database Schema

### Core Tables

- **users** - User accounts with email & password
- **businesses** - Business profiles (GSTIN, address, tax type)
- **business_users** - Mapping users to businesses with roles
- **parties** - Customers and suppliers
- **products** - Products and services with tax rates
- **invoices** - Invoices with DRAFT/FINAL states
- **invoice_items** - Line items with tax breakdown
- **payments** - Payment records per invoice
- **party_ledger_entries** - Append-only party accounting ledger (running balances)
- **invoice_communications** - Per-day idempotent invoice communication tracking (sent/reminder)
- **business_settings** - Business-level settings (invoice numbering defaults, due days, etc.)
- **stock_ledger** - Append-only stock movements
- **credit_notes** - Adjustments to invoices
- **subscriptions** - Business subscriptions to plans
- **audit_logs** - Activity tracking

### Key Indexes

- `business_id` on all core tables (multi-tenancy)
- `status` on invoices (filtering)
- `created_at` on audit_logs (time-series queries)
- Unique constraints on invoice numbers per business

## 🔐 Authentication

### Signup (OTP)

**Step 1: Request OTP**

```bash
curl -X POST http://localhost:3000/api/auth/signup/request-otp \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123",
    "firstName": "John",
    "lastName": "Doe",
    "businessName": "Acme Corp"
  }'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "success": true,
    "message": "OTP sent to email",
    "email": "user@example.com",
    "expiresIn": 600000
  },
  "message": "OTP sent successfully"
}
```

**Step 2: Verify OTP**

```bash
curl -X POST http://localhost:3000/api/auth/signup/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "otp": "123456",
    "password": "SecurePass123",
    "firstName": "John",
    "lastName": "Doe",
    "businessName": "Acme Corp"
  }'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe"
    },
    "business": {
      "id": 1,
      "name": "Acme Corp",
      "organizationCode": "ABC123"
    },
    "tokens": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "30m"
    }
  },
  "message": "User registered successfully"
}
```

### Login (OTP)

**Step 1: Request OTP**

```bash
curl -X POST http://localhost:3000/api/auth/login/request-otp \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123",
    "organizationCode": "ABC123"
  }'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "success": true,
    "message": "OTP sent to email",
    "email": "user@example.com",
    "expiresIn": 600000
  },
  "message": "OTP sent successfully"
}
```

**Step 2: Verify OTP**

```bash
curl -X POST http://localhost:3000/api/auth/login/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "otp": "123456",
    "organizationCode": "ABC123"
  }'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe"
    },
    "business": {
      "id": 1,
      "name": "Acme Corp",
      "organizationCode": "ABC123"
    },
    "tokens": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "30m"
    }
  },
  "message": "Login successful"
}
```

> **Rate Limiting:** Auth OTP endpoints are rate-limited to **50 requests per 15 minutes** per IP. Other endpoints allow 100 requests per 15 minutes.

### Refresh Token

Refresh tokens are rotated on every use. The server stores a SHA-256 hash in the DB—
only one active refresh token per user exists at any time. If a previously-rotated token
is reused, all tokens for that user are revoked as a security precaution.

```bash
curl -X POST http://localhost:3000/api/auth/refresh-token \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "eyJhbGc..."
  }'
```

### Logout

Logout invalidates the user's refresh token in the database.

```bash
curl -X POST http://localhost:3000/api/auth/logout \
  -H "Authorization: Bearer eyJhbGc..."
```

### Using Access Token

All protected endpoints require the Bearer token:

```bash
curl -X GET http://localhost:3000/api/business/profile \
  -H "Authorization: Bearer eyJhbGc..."
```

## 📄 Invoice Management

### Create Invoice (Draft)

Supports idempotency via the `Idempotency-Key` header to prevent duplicate invoices on retries.

```bash
curl -X POST http://localhost:3000/api/invoices \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: unique-request-id-123" \
  -d '{
    "partyId": 1,
    "invoiceDate": "2024-02-15",
    "dueDate": "2024-03-15",
    "items": [
      {
        "productId": 1,
        "quantity": "5.00",
        "unitPrice": "100.00",
        "discountPercent": "10"
      },
      {
        "productId": 2,
        "quantity": "2.00",
        "unitPrice": "250.00"
      }
    ],
    "discountAmount": "0",
    "notes": "Payment terms: Net 30"
  }'
```

**Tax Calculation (Server-side):**

- Same state (party state = business state): CGST + SGST
- Different state: IGST
- Tax rates from product configuration

### Finalize Invoice (OWNER only)

Requires an `Idempotency-Key` header. Finalization is idempotent—if the invoice is
already `FINAL`, the same response is returned without side effects.

```bash
curl -X POST http://localhost:3000/api/invoices/1/finalize \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Idempotency-Key: finalize-inv-1-uuid"
```

**Note:** Once finalized, invoice cannot be modified or deleted. Automatic stock ledger entries created. Issue a **credit note** instead.

### Update Invoice (DRAFT only)

```bash
curl -X PUT http://localhost:3000/api/invoices/1 \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "partyId": 1,
    "invoiceDate": "2024-02-20",
    "dueDate": "2024-03-20",
    "items": [
      {
        "productId": 1,
        "quantity": "10.00",
        "unitPrice": "100.00"
      }
    ]
  }'
```

**Note:** When `discountAmount` or `discountPercent` changes, the server automatically recalculates `subTotal` and `totalAmount`. Returns `409 Conflict` for finalized or cancelled invoices.

### Invoice PDF

Retrieve a signed download URL for the invoice PDF (requires Supabase Storage configuration).

```bash
curl -X GET http://localhost:3000/api/invoices/1/pdf \
  -H "Authorization: Bearer eyJhbGc..."
```

**Response (PDF available):**

```json
{
  "success": true,
  "data": {
    "invoiceId": 1,
    "invoiceNumber": "INV-2024-0001",
    "downloadUrl": "https://your-project.supabase.co/storage/v1/...",
    "format": "pdf",
    "generatedAt": "2024-02-20T10:30:00.000Z"
  },
  "message": "Invoice PDF URL retrieved successfully"
}
```

**Response (storage not configured):**

```json
{
  "success": true,
  "data": {
    "invoiceId": 1,
    "invoiceNumber": "INV-2024-0001",
    "downloadUrl": null,
    "format": "pdf",
    "message": "PDF generated but storage is not configured. Configure Supabase Storage to enable downloads."
  },
  "message": "Invoice PDF not available"
}
```

### Record Payment

````bash
curl -X POST http://localhost:3000/api/invoices/1/payments \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "500.00",
    "paymentMethod": "BANK_TRANSFER",
    "referenceNumber": "TXN123456",
    "notes": "Partial payment"
  }'

### Invoice Communication Tracking (Idempotent per day)

Mark an invoice as sent:

```bash
curl -X POST http://localhost:3000/api/invoices/1/mark-sent \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: inv-1-sent-2026-02-16" \
  -d '{
    "channel": "WHATSAPP",
    "metadata": { "template": "invoice_v1" }
  }'
````

Mark an invoice reminder:

```bash
curl -X POST http://localhost:3000/api/invoices/1/mark-reminder \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: inv-1-reminder-2026-02-16" \
  -d '{
    "channel": "EMAIL"
  }'
```

````

### Get Invoice with Items

```bash
curl -X GET http://localhost:3000/api/invoices/1 \
  -H "Authorization: Bearer eyJhbGc..."

> The invoice response also includes accounting-derived fields: `isOverdue`, `overdueDays`, and `dueAmount`.

## 🧾 Parties: Ledger, Balance, Statements

### Party Ledger

```bash
curl -X GET http://localhost:3000/api/parties/1/ledger \
  -H "Authorization: Bearer eyJhbGc..."
````

### Party Balance (Receivable vs Advance)

```bash
curl -X GET http://localhost:3000/api/parties/1/balance \
  -H "Authorization: Bearer eyJhbGc..."
```

### Advance / On-Account Payment (no invoice linkage)

```bash
curl -X POST http://localhost:3000/api/parties/1/payments \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: party-1-advance-2026-02-16" \
  -d '{
    "amount": "1000.00",
    "paymentMethod": "UPI",
    "referenceNumber": "UPI-XYZ",
    "notes": "Advance payment"
  }'
```

### Party Statement (JSON)

```bash
curl -X GET "http://localhost:3000/api/parties/1/statement?startDate=2026-01-01&endDate=2026-01-31&format=json" \
  -H "Authorization: Bearer eyJhbGc..."
```

### Party Statement (PDF)

```bash
curl -X GET "http://localhost:3000/api/parties/1/statement?startDate=2026-01-01&endDate=2026-01-31&format=pdf" \
  -H "Authorization: Bearer eyJhbGc..."
```

If Supabase Storage is configured, the response includes a signed `downloadUrl`. Otherwise, it returns `downloadUrl: null` and `storageConfigured: false`.

````

## 📊 Inventory & Stock

### Create Product

```bash
curl -X POST http://localhost:3000/api/products \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Premium Widget",
    "type": "STOCK",
    "hsnCode": "84213090",
    "unit": "pcs",
    "sellingPrice": "150.00",
    "purchasePrice": "100.00",
    "cgstRate": "9",
    "sgstRate": "9",
    "igstRate": "18"
  }'
````

> **Money-as-string rule:** All price, tax rate, amount, discount, and balance fields must be sent and received as strings. The server uses integer-scaled arithmetic internally to avoid float precision loss.

### Adjust Stock (Manual Adjustment, OWNER only)

Quantity is bounded to ±10,000 per operation. Reason is required.
The audit log records before/after stock quantities for forensic review.

```bash
curl -X POST http://localhost:3000/api/products/1/adjust-stock \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": "-5.00",
    "reason": "Inventory correction - stock count mismatch"
  }'
```

### View Stock Report

```bash
curl -X GET http://localhost:3000/api/products/stock/report \
  -H "Authorization: Bearer eyJhbGc..."
```

### Stock Ledger (Audit Trail)

```bash
curl -X GET http://localhost:3000/api/products/1/ledger \
  -H "Authorization: Bearer eyJhbGc..."
```

**Movement Types:**

- `SALE` - Invoice sold
- `PURCHASE` - Stock purchase
- `ADJUSTMENT` - Manual adjustment
- `RETURN` - Customer return

## � Credit Notes

Credit notes are issued against finalized invoices for returns, adjustments, or corrections.

### Create Credit Note

```bash
curl -X POST http://localhost:3000/api/credit-notes \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "invoiceId": 1,
    "reason": "Goods returned by customer",
    "amount": "500.00"
  }'
```

### List Credit Notes

```bash
curl -X GET http://localhost:3000/api/credit-notes \
  -H "Authorization: Bearer eyJhbGc..."
```

### Finalize Credit Note (OWNER only)

```bash
curl -X POST http://localhost:3000/api/credit-notes/1/finalize \
  -H "Authorization: Bearer eyJhbGc..."
```

### Delete Credit Note (OWNER only, DRAFT only)

```bash
curl -X DELETE http://localhost:3000/api/credit-notes/1 \
  -H "Authorization: Bearer eyJhbGc..."
```

## �💰 GST & Tax Reports

### GST Summary (Monthly Breakdown)

```bash
curl -X GET "http://localhost:3000/api/tax/gst-summary?startDate=2024-01-01&endDate=2024-02-28" \
  -H "Authorization: Bearer eyJhbGc..."
```

**Response:**

```json
{
  "success": true,
  "data": {
    "period": {
      "startDate": "2024-01-01",
      "endDate": "2024-02-28"
    },
    "monthlyBreakdown": [
      {
        "month": "2024-01-01",
        "cgst": "1500.00",
        "sgst": "1500.00",
        "igst": "0.00",
        "totalTax": "3000.00",
        "totalAmount": "50000.00",
        "invoiceCount": 15
      }
    ],
    "totalCgst": "3000.00",
    "totalSgst": "3000.00",
    "totalIgst": "0.00"
  }
}
```

### Itemized Tax Report

```bash
curl -X GET "http://localhost:3000/api/tax/itemized-report?startDate=2024-01-01&endDate=2024-02-28" \
  -H "Authorization: Bearer eyJhbGc..."
```

## 📈 Reports

### Sales Report

```bash
curl -X GET "http://localhost:3000/api/reports/sales?startDate=2024-01-01&endDate=2024-02-28" \
  -H "Authorization: Bearer eyJhbGc..."
```

### Party Outstanding Report

```bash
curl -X GET http://localhost:3000/api/reports/party-outstanding \
  -H "Authorization: Bearer eyJhbGc..."
```

**Shows:**

- Total invoiced per customer/supplier
- Total paid
- Outstanding amount (sorted by highest)

### Product Sales Report

```bash
curl -X GET "http://localhost:3000/api/reports/product-sales?startDate=2024-01-01&endDate=2024-02-28" \
  -H "Authorization: Bearer eyJhbGc..."
```

### Export Sales Report (JSON)

```bash
curl -X GET "http://localhost:3000/api/reports/sales/export?startDate=2024-01-01&endDate=2024-02-28" \
  -H "Authorization: Bearer eyJhbGc..."
```

**Response:**

```json
{
  "success": true,
  "data": {
    "format": "json",
    "exportedAt": "2024-02-28T12:00:00.000Z",
    "period": { "startDate": "2024-01-01", "endDate": "2024-02-28" },
    "recordCount": 25,
    "data": [...],
    "summary": { "totalAmount": "150000.00", "totalTax": "27000.00" }
  }
}
```

## 👥 Multi-Tenant Architecture

Every record includes `business_id`:

```typescript
// Automatic business scoping
const invoices = await db
  .select()
  .from(invoicesTable)
  .where(eq(invoicesTable.business_id, businessId));
```

Benefits:

- ✅ Complete data isolation
- ✅ Single database, multiple businesses
- ✅ Automatic query filtering
- ✅ Secure access control

## 🔒 Authorization Levels

**OWNER Role:**

- Full business access
- Manage users
- View/edit all records
- Cancel invoices

**STAFF Role:**

- View business data
- Create/edit own invoices
- View reports
- Cannot manage users

### OWNER-Only Routes

| Route                                 | Action                  |
| ------------------------------------- | ----------------------- |
| `PUT /api/business/profile`           | Update business profile |
| `POST /api/invoices/:id/finalize`     | Finalize invoice        |
| `DELETE /api/invoices/:id`            | Delete invoice          |
| `DELETE /api/products/:id`            | Delete product          |
| `POST /api/products/:id/adjust-stock` | Stock adjustment        |
| `DELETE /api/parties/:id`             | Delete party            |
| `POST /api/credit-notes/:id/finalize` | Finalize credit note    |
| `DELETE /api/credit-notes/:id`        | Delete credit note      |
| `POST /api/subscriptions`             | Create subscription     |
| `GET /api/audit/*`                    | View audit logs         |

### Middleware Stack

All protected routes pass through:

1. **`rateLimit`** — Global rate limiting (100 req/15 min), stricter on auth (50 req/15 min)
2. **`authenticate`** — Verify JWT, attach `req.user`
3. **`enforceBusinessScope`** — Ensure `business_id` on every query matches the user's business
4. **`authorizeRole("OWNER")`** — (on restricted routes) Reject non-OWNER users with 403
5. **`idempotencyGuard`** — (on write endpoints) Prevent duplicate operations via `Idempotency-Key` header
6. **`requireIdempotencyKey`** — (on finalize) Reject requests without `Idempotency-Key` header

## 💰 Money Handling Rules

This is a **financial system** — all money arithmetic is decimal-safe.

| Rule                    | Detail                                                                                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Input format**        | All money fields (prices, amounts, discounts, tax rates, balances) must be sent as **strings** (e.g. `"100.00"`, not `100`). Zod rejects numeric inputs at the API boundary. |
| **Internal arithmetic** | `src/utils/money.ts` scales values to integer minor units (×100) before arithmetic, preventing floating-point drift (e.g. `0.1 + 0.2 ≠ 0.3`).                                |
| **Output format**       | All money fields leave the API as strings.                                                                                                                                   |
| **No `parseFloat`**     | Service-layer code never uses `parseFloat()` or `Number()` on money values.                                                                                                  |

### Example — correct usage

```typescript
import { moneyAdd, moneyPercent, moneyMultiply } from "./utils/money";

const lineTotal = moneyMultiply("100.00", "5"); // "500.00"
const tax = moneyPercent(lineTotal, "18"); // "90.00"
const total = moneyAdd(lineTotal, tax); // "590.00"
```

## 📅 Reporting Date Range Limits

All date-range reports (sales, GST, product sales, exports) enforce:

- **Maximum 12-month range** — requests exceeding this return `400 Bad Request`
- **Start ≤ End** — start date must not be after end date

These are validated at the Zod schema level (`DateRangeSchema`) before reaching service code.

## 📝 Audit Logging

All critical actions are logged automatically. Audit log access is **OWNER-only**.

```bash
curl -X GET "http://localhost:3000/api/audit?page=1&pageSize=20" \
  -H "Authorization: Bearer eyJhbGc..."
```

**Logged Actions:**

| Action     | Resource Types                                                  |
| ---------- | --------------------------------------------------------------- |
| `CREATE`   | INVOICE, PAYMENT, PRODUCT, PARTY, CREDIT_NOTE, STOCK_ADJUSTMENT |
| `UPDATE`   | INVOICE, PRODUCT, PARTY                                         |
| `DELETE`   | INVOICE, PRODUCT, PARTY, CREDIT_NOTE                            |
| `FINALIZE` | INVOICE, CREDIT_NOTE                                            |
| `CANCEL`   | INVOICE                                                         |

## ✅ Validation

All inputs validated with Zod:

- Email format validation
- Password strength (8+ chars, uppercase, lowercase, digit)
- GSTIN format (15 chars)
- PAN format (10 chars)
- Decimal precision validation
- Business/party ownership verification

**Error Response:**

```json
{
  "success": false,
  "error": "Validation error",
  "details": [
    {
      "path": "items.0.quantity",
      "message": "Invalid decimal format"
    }
  ]
}
```

## 🛡️ Error Handling

Consistent error responses:

```json
{
  "success": false,
  "error": "Invoice not found",
  "details": {
    "code": "NOT_FOUND"
  }
}
```

**HTTP Status Codes:**

- `200` - Success
- `201` - Created
- `400` - Bad request (validation)
- `401` - Unauthorized
- `403` - Forbidden (permission denied)
- `404` - Not found
- `409` - Conflict (duplicate, state violation)
- `429` - Too many requests (rate limited)
- `500` - Server error

## 🚦 Rate Limiting

Two tiers of rate limiting are applied:

| Scope             | Limit                        | Endpoints                                                                                                                                      |
| ----------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Global**        | 100 requests / 15 min per IP | All endpoints                                                                                                                                  |
| **Auth (strict)** | 50 requests / 15 min per IP  | `POST /api/auth/signup/request-otp`, `POST /api/auth/signup/verify-otp`, `POST /api/auth/login/request-otp`, `POST /api/auth/login/verify-otp` |

**Headers Returned on Every Response:**

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 85
X-RateLimit-Reset: 1708012345
```

When the limit is exceeded, the API returns `429 Too Many Requests`:

```json
{
  "success": false,
  "error": "Too many requests, please try again later"
}
```

## 💾 Database Queries

All queries optimized:

### Efficient Stock Calculation

```typescript
// Derived from stock_ledger (never stored)
const currentStock = await db
  .select({
    quantity: sql`SUM(${stockLedger.quantity})`,
  })
  .from(stockLedger)
  .where(eq(stockLedger.product_id, productId));
```

### Indexed Access

```typescript
// Indexed for fast filtering
db.select()
  .from(invoices)
  .where(
    and(
      eq(invoices.business_id, businessId), // Index
      eq(invoices.status, "FINAL"), // Index
      gte(invoices.invoice_date, startDate) // Index
    )
  );
```

## 📦 Deployment

### Build for Production

```bash
bun run build
bun run type-check
```

### Run Production Server

```bash
NODE_ENV=production bun dist/index.js
```

### Environment Variables (Production)

```env
DATABASE_URL=postgresql://user:password@host:5432/billbook
JWT_SECRET=<min 32 chars, use strong random string>
JWT_REFRESH_SECRET=<min 32 chars, use strong random string>
JWT_EXPIRY=30m
JWT_REFRESH_EXPIRY=7d
ALLOWED_ORIGINS=https://yourdomain.com
PORT=3000
NODE_ENV=production

# Supabase Storage (optional — for invoice PDF storage)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service role key from Supabase dashboard>
SUPABASE_STORAGE_BUCKET=invoices

# Email/OTP (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<smtp username>
SMTP_PASSWORD=<smtp password or app password>
SMTP_SECURE=false
MAIL_FROM_ADDRESS=noreply@yourdomain.com
APP_URL=https://yourdomain.com
```

## 🧪 Development

### Type Checking

```bash
bun run type-check
```

### Database Studio (Drizzle)

```bash
bun run db:studio
```

Interactive UI for exploring database

## 📚 API Documentation

### Core Endpoint Categories

| Category          | Endpoints              | Auth       | Notes                 |
| ----------------- | ---------------------- | ---------- | --------------------- |
| **Auth**          | `/api/auth/*`          | Required\* | signup/login public   |
| **Business**      | `/api/business/*`      | Required   | PUT is OWNER-only     |
| **Invoices**      | `/api/invoices/*`      | Required   | finalize/delete OWNER |
| **Products**      | `/api/products/*`      | Required   | DELETE is OWNER-only  |
| **Parties**       | `/api/parties/*`       | Required   | DELETE is OWNER-only  |
| **Credit Notes**  | `/api/credit-notes/*`  | Required   | finalize/delete OWNER |
| **Tax**           | `/api/tax/*`           | Required   |                       |
| **Reports**       | `/api/reports/*`       | Required   |                       |
| **Subscriptions** | `/api/subscriptions/*` | Required   | POST is OWNER-only    |
| **Audit**         | `/api/audit/*`         | Required   | OWNER-only            |

\*Auth signup/login don't require token

### Business Profile Schema

The **Business Profile** endpoint (`PUT /api/business/profile`) supports comprehensive onboarding with the following fields:

#### Required Fields

- **name** (string) - Business name

#### Location & Address

- **country** (string) - Country (defaults to "India")
- **phone** (string) - Phone number without dial code (e.g., "+919876543210")
- **street** (string) - Street address
- **area** (string) - Area/locality (e.g., "Koramangala")
- **city** (string) - City name
- **state** (string) - State/province
- **pincode** (string) - PIN/ZIP code

#### Business Classification

- **businessType** (string) - Type of business (e.g., "Retail", "Wholesale")
- **industryType** (string) - Industry category (e.g., "E-commerce", "Manufacturing")
- **registrationType** (string) - Legal structure (e.g., "Private Limited", "Partnership")

#### Tax & Compliance

- **gstin** (string) - GST Identification Number (validated format: `29ABCDE1234F1Z5`)
- **pan** (string) - Permanent Account Number (validated format: `ABCDE1234F`)
- **financialYearStart** (number, 1-12) - Month when financial year starts (default: 4 = April)

#### Customization

- **extraDetails** (array) - Flexible key-value pairs for additional details
  ```json
  [
    { "key": "TAN", "value": "ABCD12345E" },
    { "key": "CIN", "value": "U12345AB2023PTC123456" }
  ]
  ```
- **signatureUrl** (string) - URL to signature image for invoices

#### Legacy Fields (backward compatibility)

- **address** (string) - Full address (use new fields for structured data)
- **postalCode** (string) - Alternative to pincode
- **email** (string) - Business email
- **taxType** (enum: "GST" | "NON_GST") - Default: "GST"

#### Example Request

```json
{
  "name": "Acme Corp",
  "country": "India",
  "phone": "+919876543210",
  "businessType": "Retail",
  "industryType": "E-commerce",
  "registrationType": "Private Limited",
  "street": "123 Main Street",
  "area": "Koramangala",
  "city": "Bangalore",
  "state": "Karnataka",
  "pincode": "560034",
  "gstin": "29ABCDE1234F1Z5",
  "pan": "ABCDE1234F",
  "financialYearStart": 4,
  "extraDetails": [{ "key": "TAN", "value": "ABCD12345E" }],
  "signatureUrl": "https://storage.example.com/signatures/abc123.png"
}
```

## 🎯 Key Design Decisions

1. **Append-Only Stock Ledger** - Historical accuracy, no data loss
2. **Immutable Finalized Invoices** - Compliance, audit trail — use credit notes for adjustments
3. **Server-Side Tax Calculation** - Trust backend, prevent fraud
4. **Atomic Transactions** - Consistency, no orphaned records
5. **Multi-Tenant by Design** - Security, scalability
6. **Strong Typing** - Fewer bugs, better DX
7. **RBAC with Middleware** - `authorizeRole` + `enforceBusinessScope` for consistent authorization
8. **CORS Lockdown** - `ALLOWED_ORIGINS` env var controls permitted origins
9. **Idempotency Guard** - DB-backed `Idempotency-Key` with 24h TTL prevents duplicate write operations
10. **Soft Deletes** - Invoices are cancelled (status → `CANCELLED`), records retain `deletedAt` timestamps
11. **Graceful Degradation** - Supabase Storage is optional; PDF endpoints work without it
12. **Money-as-String** - All money fields are strings; decimal-safe arithmetic via integer-scaled utility prevents float precision loss
13. **Refresh Token Rotation** - DB-stored SHA-256 hash, one active token per user, automatic invalidation on rotation
14. **Stock Adjustment Accountability** - OWNER-only, reason required, ±10k bounds, before/after quantities in audit log
15. **Report Date Guardrails** - Max 12-month range on all date-range reports, enforced at Zod validation layer

## 📖 Architecture Patterns

### Repository Pattern

```
Routes → Controller → Service → Repository → Database
```

### Error Handling

- Custom `ApiError` class
- Centralized error middleware
- Async wrapper for route handlers

### Validation

- Zod schemas for all inputs
- Server-side validation everywhere
- Type-safe request/response

## 🚀 Performance Considerations

- Pagination on list endpoints (default: 20, max: 100)
- Database indexes on frequently queried fields
- Efficient SQL for reports (group by, sum aggregations)
- Connection pooling via node-postgres
- JWT verification on each request

## 📄 License

Proprietary - BillBook

## 🤝 Support

For issues, questions, or contributions, contact the development team.

---

**Built with ❤️ using Bun, Express, and TypeScript**
