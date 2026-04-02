# BillBook API

Multi-tenant billing & invoicing backend: **Bun** · **Express** · **TypeScript** · **PostgreSQL** · **Drizzle ORM**.

| [Features](#-features) | [Tech stack](#-tech-stack) | [Install](#-installation) | [API docs](#-api-documentation) |
| ---------------------- | -------------------------- | ------------------------- | ------------------------------- |

### Quick start

```bash
bun install && cp .env.example .env   # set DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET
docker-compose up -d                 # PostgreSQL
bun run db:generate && bun run db:migrate && bun run dev   # generate migrations, run them, then start
```

Then open **http://localhost:8000/api/docs** for the interactive API reference (or whatever `PORT` is in `.env`; default is **8000**).

---

## 🚀 Features

### Core

| Feature            | Description                                       |
| ------------------ | ------------------------------------------------- |
| **Multi-tenant**   | All data scoped by `business_id`                  |
| **Auth**           | JWT + refresh tokens, RBAC (OWNER / STAFF)        |
| **Token rotation** | One active refresh token per user, DB-stored hash |

### Billing & Invoicing

| Feature                  | Description                                              |
| ------------------------ | -------------------------------------------------------- |
| **Invoices**             | Draft → Final; atomic, immutable once finalized          |
| **Money**                | String amounts + integer-scaled math (no float errors)   |
| **Party ledger**         | Append-only; invoice debits, payment/credit-note credits |
| **Advance payments**     | Payments without invoice; negative balance = advance     |
| **Statements**           | JSON or PDF (Supabase Storage, signed URLs)              |
| **Credit notes**         | Against finalized invoices; inventory-safe               |
| **PDFs**                 | Server-generated; ₹ font; multi-page; HSN/SAC on lines   |
| **Mark sent / reminder** | Idempotent per-day tracking                              |

### Inventory & Items

| Feature          | Description                                          |
| ---------------- | ---------------------------------------------------- |
| **Items**        | STOCK or SERVICE; units, categories                  |
| **Stock ledger** | Append-only; SALE, PURCHASE, ADJUSTMENT, RETURN      |
| **Adjustments**  | OWNER-only; reason required; ±10k limit; audit trail |
| **Alerts**       | e.g. low stock; unread filter; mark read             |

### Tax & Reports

| Feature           | Description                                                      |
| ----------------- | ---------------------------------------------------------------- |
| **GST**           | CGST/SGST/IGST by state; HSN/SAC                                 |
| **Reports**       | Sales, party outstanding, item sales; export; max 12-month range |
| **Subscriptions** | Plans and usage limits                                           |

### Security & Operations

| Feature          | Description                                                    |
| ---------------- | -------------------------------------------------------------- |
| **Idempotency**  | `Idempotency-Key` header; required for finalize                |
| **Audit**        | Critical actions logged; OWNER-only access                     |
| **Soft deletes** | Invoices cancelled; parties/items/credit notes use `deletedAt` |
| **Rate limits**  | 100/15min global; 50/15min on auth OTP                         |
| **CORS**         | Configurable origins                                           |
| **Storage**      | Optional Supabase for PDFs                                     |

## 📋 Tech Stack

| Layer      | Choice                         |
| ---------- | ------------------------------ |
| Runtime    | Bun 1.0+                       |
| Framework  | Express.js + TypeScript        |
| Database   | PostgreSQL + Drizzle ORM       |
| Auth       | JWT + refresh tokens, bcryptjs |
| Validation | Zod                            |
| Storage    | Supabase (optional, for PDFs)  |
| API docs   | Swagger UI · OpenAPI 3.0.3     |

## 🏗️ Project Structure

```
billbook-api/
├── src/
│   ├── server.ts                # Server startup & lifecycle
│   ├── app.ts                   # Express app configuration
│   ├── config.ts                # Environment configuration
│   ├── routers.ts               # Route aggregation
│   ├── swagger/                 # OpenAPI (index, components, paths)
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
│   │   ├── invoice-pdf.ts       # Invoice PDF renderer (React-PDF)
│   │   ├── money.ts             # Decimal-safe money arithmetic (integer-scaled)
│   │   ├── request.helpers.ts   # Request context helpers (getUserId, getBusinessId)
│   │   ├── response.helper.ts   # Response formatting
│   │   ├── storage.ts           # Supabase Storage (upload, signed URL, delete)
│   │   └── validation.ts        # Centralized Zod schemas
│   ├── assets/
│   │   └── fonts/               # Embedded PDF fonts (see OFL/Apache license files inside)
│   └── modules/                 # Each module: routes → controller → service → repository
│       ├── auth/                # User signup, login, logout, refresh
│       ├── business/            # Business profile, settings, dashboard
│       ├── invoice/             # Invoice CRUD, finalization, payments
│       ├── inventory/           # Items, stock, units, categories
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

1. **Navigate to the project directory** (e.g. after cloning: `cd billbook-api`)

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
   ALLOWED_ORIGINS=http://localhost:5173,http://localhost:8000
   PORT=8000
   NODE_ENV=development
   ```

   **Optional — Email/OTP (SMTP):**

   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your-email@gmail.com
   SMTP_PASSWORD=your-app-password
   SMTP_SECURE=false
   MAIL_FROM_ADDRESS=noreply@billbook.app
   APP_URL=http://localhost:8000
   ```

   **Optional — Supabase Storage** (invoice PDFs + party statement PDFs):

   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   SUPABASE_STORAGE_BUCKET=invoices
   ```

6. **Generate and run migrations** (one step: generate from schema, then apply)

   ```bash
   bun run db:generate && bun run db:migrate
   ```

7. **Start development server**
   ```bash
   bun run dev
   ```

The server will start on `http://localhost:8000` unless you set `PORT` in `.env`.

**API Documentation (Swagger UI):** `http://localhost:8000/api/docs`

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

OTP-based signup and login; JWT access + refresh tokens; one active refresh token per user (DB-stored hash). Protected routes use `Authorization: Bearer <token>`. Auth OTP: 50 req/15 min; others: 100 req/15 min. **See Swagger for request/response details.**

## 📄 Invoices, Parties, Items, Credit Notes, Tax, Reports

All request/response schemas, examples, and try-it-now are in **Swagger** at `/api/docs`. Summary: invoices (Draft → Final, idempotency key required for finalize), parties (ledger, balance, advance payments, statement JSON/PDF, consignees), items at `/api/items` (units, categories, stock, adjustments OWNER-only), credit notes, GST/tax reports, **reports** (receipt/invoice/payout registers, debt register, dashboard; date-ranged registers use max 12-month range). Money fields are strings; stock ledger types: SALE, PURCHASE, ADJUSTMENT, RETURN.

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

| Route                                 | Action                                               |
| ------------------------------------- | ---------------------------------------------------- |
| `PUT /api/business/profile`           | Update business profile                              |
| `POST /api/invoices/:id/finalize`     | Finalize invoice                                     |
| `DELETE /api/invoices/:id`            | Cancel draft invoice (JSON body: `reason`, required) |
| `DELETE /api/items/:id`               | Delete item                                          |
| `POST /api/items/:id/adjust-stock`    | Stock adjustment                                     |
| `POST/DELETE /api/items/units/*`      | Create/delete custom unit                            |
| `DELETE /api/items/categories/:id`    | Delete category                                      |
| `DELETE /api/parties/:id`             | Delete party                                         |
| `POST /api/credit-notes/:id/finalize` | Finalize credit note                                 |
| `DELETE /api/credit-notes/:id`        | Delete credit note                                   |
| `POST /api/subscriptions`             | Create subscription                                  |
| `GET /api/audit/*`                    | View audit logs                                      |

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

(Error response shape is documented in Swagger.)

## 🛡️ Error Handling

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

**Headers:** `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`. On limit exceeded: `429 Too Many Requests`.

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
PORT=8000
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

Use **Swagger UI** at [http://localhost:8000/api/docs](http://localhost:8000/api/docs) (when the server is running; port matches `PORT` in `.env`) for all endpoints, request/response schemas, and try-it-now. OpenAPI spec: `/api/docs/swagger.json`.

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
