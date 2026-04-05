# BillBook API

Production-oriented **multi-tenant billing and invoicing** API: Express, TypeScript, PostgreSQL, and Drizzle ORM. Run locally with **Bun**.

## Quick start

```bash
bun install
cp .env.example .env   # set DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET
docker compose up -d   # PostgreSQL
bun run db:generate && bun run db:migrate && bun run dev
```

- **API (dev):** `http://localhost:8000` (or your `PORT`)
- **Interactive docs:** `http://localhost:8000/api/docs`
- **OpenAPI JSON:** `http://localhost:8000/api/docs/swagger.json`

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Setup](#setup)
- [Scripts](#scripts)
- [API reference](#api-reference)
- [Architecture notes](#architecture-notes)
- [Deployment](#deployment)
- [License](#license)

## Features

- **Multi-tenant:** Data scoped by `business_id` on all core tables.
- **Auth:** OTP signup/login for businesses; JWT access + refresh (hashed refresh tokens in DB). Roles: **OWNER**, **STAFF**, and **ADMIN** (reserved platform org).
- **Invoices:** Draft → final; finalized invoices are immutable. Finalize requires `Idempotency-Key`.
- **Money:** Amounts are strings end-to-end; arithmetic uses integer-scaled helpers (`src/utils/money.ts`).
- **Parties:** Ledger (append-only), balances, advances, statements (JSON/PDF when storage is configured).
- **Payments & receipts:** Dedicated `/api/payments` and `/api/receipts` modules.
- **Inventory:** Items (STOCK/SERVICE), units, categories, append-only stock ledger, OWNER-only adjustments with audit.
- **Credit notes:** Against finalized invoices; inventory-aware where applicable.
- **Tax & reports:** GST-oriented flows and reporting (date ranges capped at 12 months).
- **Admin (platform):** `ADMIN` role — list businesses, extend business validity (`/api/admin/...`).
- **Operations:** Rate limits, CORS via `ALLOWED_ORIGINS`, optional Supabase Storage for PDFs, audit log (OWNER-visible).

For exact paths, bodies, and response shapes, use **Swagger** — it stays in sync with the implementation.

## Tech stack

| Area       | Choice                  |
| ---------- | ----------------------- |
| Runtime    | Bun 1.0+                |
| HTTP       | Express 4, TypeScript   |
| Database   | PostgreSQL, Drizzle ORM |
| Auth       | JWT, bcryptjs           |
| Validation | Zod                     |
| PDFs       | @react-pdf/renderer     |
| Storage    | Supabase (optional)     |
| API docs   | Swagger UI, OpenAPI 3   |

## Project layout

```
billbook-api/
├── src/
│   ├── server.ts          # Entry & lifecycle
│   ├── app.ts             # Express app
│   ├── config.ts          # Env configuration
│   ├── routers.ts         # Mounts all API routes
│   ├── swagger/           # OpenAPI spec (paths, components)
│   ├── db/
│   │   ├── client.ts
│   │   ├── migrate.ts
│   │   └── schema/        # Drizzle table definitions
│   ├── middleware/        # auth, errors, idempotency, rate limits
│   ├── modules/           # routes → controller → service → repository
│   │   ├── admin/
│   │   ├── alerts/
│   │   ├── audit/
│   │   ├── auth/
│   │   ├── business/
│   │   ├── creditnotes/
│   │   ├── inventory/
│   │   ├── invoice/
│   │   ├── parties/
│   │   ├── payment/
│   │   ├── receipt/
│   │   ├── reporting/
│   │   └── tax/
│   ├── dtos/              # Response shapes & mappers
│   ├── utils/             # money, jwt, pdf, storage, validation, etc.
│   └── assets/fonts/      # PDF fonts (see license files in-tree)
├── drizzle/               # Generated SQL migrations + meta snapshots
├── docker-compose.yml
├── Dockerfile
├── drizzle.config.ts
└── package.json
```

## Setup

### Prerequisites

- [Bun](https://bun.sh) 1.0+
- PostgreSQL 13+ (Docker Compose is the simplest local option)

### Steps

1. Clone and enter the repo.
2. `bun install`
3. `cp .env.example .env` and set at least:

   | Variable             | Purpose                      |
   | -------------------- | ---------------------------- |
   | `DATABASE_URL`       | PostgreSQL connection string |
   | `JWT_SECRET`         | Min 32 characters            |
   | `JWT_REFRESH_SECRET` | Min 32 characters            |
   | `PORT`               | Default `8000`               |
   | `ALLOWED_ORIGINS`    | Comma-separated CORS origins |

4. Start Postgres: `docker compose up -d`
5. `bun run db:generate && bun run db:migrate`
6. `bun run dev`

### Optional environment

- **SMTP** — OTP email; see variables under “EMAIL / OTP” in `.env.example`.
- **Supabase** — `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` for uploaded PDFs and signed URLs.

## Scripts

| Command               | Description                                         |
| --------------------- | --------------------------------------------------- |
| `bun run dev`         | Dev server (nodemon)                                |
| `bun run build`       | TypeScript compile + static assets                  |
| `bun run start`       | Run compiled app (`dist/server.js`)                 |
| `bun run type-check`  | `tsc --noEmit`                                      |
| `bun run db:generate` | Build + Drizzle `generate`                          |
| `bun run db:migrate`  | Apply migrations                                    |
| `bun run db:push`     | Build + `drizzle-kit push` (dev/schema experiments) |
| `bun run db:studio`   | Drizzle Studio                                      |
| `bun run lint`        | ESLint + type-check                                 |

## API reference

Use **Swagger UI** at `/api/docs` for:

- All routes (`/api/auth`, `/api/business`, `/api/invoices`, `/api/items`, `/api/parties`, `/api/payments`, `/api/receipts`, `/api/tax`, `/api/reports`, `/api/credit-notes`, `/api/audit`, `/api/alerts`, `/api/admin`, …)
- Request/response schemas and examples
- Try-it-out requests

**Health:** `GET /api/health` — liveness JSON.

## Architecture notes

- **Tenancy:** Every query for business data goes through middleware that enforces the user’s `business_id` (except platform admin flows).
- **RBAC:** `OWNER` for destructive or high-impact actions (finalize/cancel invoice, stock adjustment, etc.); `STAFF` for day-to-day operations; `ADMIN` for platform routes under `/api/admin`.
- **Money:** Send and receive monetary fields as **strings**. Do not use `parseFloat` / `Number` on money in services — use `src/utils/money.ts`.
- **Idempotency:** Important writes (e.g. invoice finalize) expect `Idempotency-Key`; behavior is documented per route in OpenAPI.
- **Stock:** Current quantity is derived from the append-only `stock_ledger` (not a silently mutable counter).
- **Audit:** Critical actions are logged; viewing audit data is **OWNER**-only.

### Core data model (high level)

Users, businesses, business membership (`business_users`), parties, items/products, invoices & line items, payments, receipts, party ledger, stock ledger, credit notes, business settings, alerts, audit logs. Platform **admin** may use business validity fields (see migrations and `src/utils/business-validity.ts`). Schema details live under `src/db/schema/` and in Drizzle migrations.

## Deployment

```bash
bun run build
bun run type-check   # optional CI gate
NODE_ENV=production bun run start
```

Set strong `JWT_*` secrets, restrict `ALLOWED_ORIGINS`, and use a managed PostgreSQL instance with `DATABASE_URL`. Configure SMTP and Supabase the same way as in development if you need OTP email and stored PDFs.

## License

Proprietary — BillBook.
