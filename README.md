# BillBook API - Production-Ready SaaS Backend

A comprehensive, multi-tenant billing and invoicing SaaS platform built with **Bun**, **Express.js**, **TypeScript**, **PostgreSQL**, and **Drizzle ORM**.

## 🚀 Features

- **Multi-tenant Architecture** - Every record scoped by `business_id`
- **Authentication & Authorization** - JWT access + refresh tokens with role-based access control
- **Invoicing Engine** - Draft/Final state management, atomic transactions, immutable finalized invoices
- **Inventory System** - Append-only stock ledger, automatic stock tracking
- **GST/Tax Engine** - CGST/SGST/IGST calculation based on state, HSN/SAC codes
- **Comprehensive Reporting** - Sales, GST, stock, and party outstanding reports
- **Subscription Management** - Plan-based limits, usage tracking
- **Credit Notes** - Issue credit notes against finalized invoices
- **Audit Logging** - Track all critical actions (OWNER-only access)
- **CORS Protection** - Configurable allowed origins
- **Production-Ready** - Strong typing, validation, error handling, rate limiting

## 📋 Tech Stack

- **Runtime**: Bun 1.0+
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: JSON Web Tokens (JWT)
- **Validation**: Zod
- **Password**: bcryptjs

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
│   │   └── rateLimit.ts         # Rate limiting
│   ├── utils/
│   │   ├── base-repository.ts   # Generic CRUD repository (defaultScope, transactions)
│   │   ├── jwt.ts               # JWT utilities
│   │   ├── hash.ts              # Password hashing
│   │   ├── request.helpers.ts   # Request context helpers (getUserId, getBusinessId)
│   │   ├── response.helper.ts   # Response formatting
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
   ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
   PORT=3000
   NODE_ENV=development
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

### Signup

```bash
curl -X POST http://localhost:3000/api/auth/signup \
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
    "user": {
      "id": 1,
      "email": "user@example.com",
      "firstName": "John",
      "lastName": "Doe"
    },
    "business": {
      "id": 1,
      "name": "Acme Corp"
    },
    "tokens": {
      "accessToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresIn": "15m"
    }
  },
  "message": "User registered successfully"
}
```

### Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "SecurePass123"
  }'
```

### Refresh Token

```bash
curl -X POST http://localhost:3000/api/auth/refresh-token \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "eyJhbGc..."
  }'
```

### Logout

```bash
curl -X POST http://localhost:3000/api/auth/logout \
  -H "Authorization: Bearer eyJhbGc..."
```

> Stateless JWT — the client should discard tokens on logout. A token blacklist can be added for strict invalidation.

### Using Access Token

All protected endpoints require the Bearer token:

```bash
curl -X GET http://localhost:3000/api/business/profile \
  -H "Authorization: Bearer eyJhbGc..."
```

## 📄 Invoice Management

### Create Invoice (Draft)

```bash
curl -X POST http://localhost:3000/api/invoices \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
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

```bash
curl -X POST http://localhost:3000/api/invoices/1/finalize \
  -H "Authorization: Bearer eyJhbGc..."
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

### Record Payment

```bash
curl -X POST http://localhost:3000/api/invoices/1/payments \
  -H "Authorization: Bearer eyJhbGc..." \
  -H "Content-Type: application/json" \
  -d '{
    "amount": "500.00",
    "paymentMethod": "BANK_TRANSFER",
    "referenceNumber": "TXN123456",
    "notes": "Partial payment"
  }'
```

### Get Invoice with Items

```bash
curl -X GET http://localhost:3000/api/invoices/1 \
  -H "Authorization: Bearer eyJhbGc..."
```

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
    "sellingPrice": 150.00,
    "purchasePrice": 100.00,
    "cgstRate": 9,
    "sgstRate": 9,
    "igstRate": 18
  }'
```

### Adjust Stock (Manual Adjustment)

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
        "cgst": 1500.0,
        "sgst": 1500.0,
        "igst": 0,
        "totalTax": 3000.0,
        "totalAmount": 50000.0,
        "invoiceCount": 15
      }
    ],
    "totalCgst": 3000.0,
    "totalSgst": 3000.0,
    "totalIgst": 0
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
| `DELETE /api/parties/:id`             | Delete party            |
| `POST /api/credit-notes/:id/finalize` | Finalize credit note    |
| `DELETE /api/credit-notes/:id`        | Delete credit note      |
| `POST /api/subscriptions`             | Create subscription     |
| `GET /api/audit/*`                    | View audit logs         |

### Middleware Stack

All protected routes pass through:

1. **`authenticate`** — Verify JWT, attach `req.user`
2. **`enforceBusinessScope`** — Ensure `business_id` on every query matches the user's business
3. **`authorizeRole("OWNER")`** — (on restricted routes) Reject non-OWNER users with 403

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
- `429` - Too many requests
- `500` - Server error

## 🚦 Rate Limiting

- **100 requests per 15 minutes** per IP
- Resets automatically after window

**Headers Returned:**

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 85
X-RateLimit-Reset: 1708012345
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
ALLOWED_ORIGINS=https://yourdomain.com
PORT=3000
NODE_ENV=production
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

## 🎯 Key Design Decisions

1. **Append-Only Stock Ledger** - Historical accuracy, no data loss
2. **Immutable Finalized Invoices** - Compliance, audit trail — use credit notes for adjustments
3. **Server-Side Tax Calculation** - Trust backend, prevent fraud
4. **Atomic Transactions** - Consistency, no orphaned records
5. **Multi-Tenant by Design** - Security, scalability
6. **Strong Typing** - Fewer bugs, better DX
7. **RBAC with Middleware** - `authorizeRole` + `enforceBusinessScope` for consistent authorization
8. **CORS Lockdown** - `ALLOWED_ORIGINS` env var controls permitted origins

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
