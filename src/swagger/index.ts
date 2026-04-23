import { config } from "../config.js";
import { swaggerComponents } from "./components.js";
import { swaggerPaths } from "./paths/index.js";

const swaggerDefinition = {
  openapi: "3.0.3",
  info: {
    title: "BillBook API",
    version: "1.0.0",
    description: [
      "**BillBook** is a multi-tenant billing and invoicing backend for Indian businesses.",
      "",
      "**Highlights:**",
      "- **Auth:** OTP-based signup/login; JWT + refresh tokens; RBAC with **role groups** and **page keys** (`page.*`) in `/api/business/permissions/catalog`; `GET /api/auth/me` returns `user.pages` for navigation and `user.permissions` as expanded capabilities for route checks.",
      "- **Invoicing:** Draft → Final lifecycle; idempotent finalization (requires `Idempotency-Key`); party ledger; **receipts** (money-in + invoice tagging); **outbound payments** (refunds, party payouts, expenses); credit notes.",
      "- **Items & stock:** Items (STOCK/SERVICE), units, categories; append-only stock ledger; stock adjustments gated by `item.adjust_stock` permission.",
      "- **Tax & reports:** GST summary, itemized tax report, export; **reports:** receipt/invoice/payout registers, unified transaction register (`business_transactions`), debt register, dashboard (max 12-month range where applicable).",
      "- **Alerts:** Low-stock and similar; list with optional `?unreadOnly=true`; PATCH to mark read.",
      "",
      "**Security:** All protected routes require `Authorization: Bearer <accessToken>`. Rate limits: 100 req/15min (global), 50 req/15min (auth OTP).",
      "",
      "**JSON responses:** Successful mutating and read operations use `{ success: true, data: <payload>, message?: string, requestId?: string }` unless the path explicitly documents otherwise (see `ApiSuccessEnvelopeBase` in components). Errors use `success: false` with `error` / `details` per the documented error schemas.",
    ].join("\n"),
    contact: {
      name: "BillBook Support",
    },
    license: {
      name: "Proprietary",
    },
  },
  servers: [
    {
      url: config.isDev ? `http://localhost:${config.port}` : "https://billbook-api.vercel.app",
      description: config.isDev ? "Local development" : "Production",
    },
    ...(config.isDev
      ? [
          {
            url: "https://billbook-api.vercel.app",
            description: "Production",
          },
        ]
      : [
          {
            url: `http://localhost:${config.port}`,
            description: "Local development",
          },
        ]),
  ],
  components: swaggerComponents,
  tags: [
    { name: "Health", description: "Service health check" },
    { name: "Alerts", description: "Business-wise alerts (e.g. low stock)" },
    { name: "Auth", description: "Authentication & authorization" },
    { name: "Admin", description: "Platform admin (reserved org; role ADMIN)" },
    { name: "Business", description: "Business profile & dashboard" },
    { name: "Items", description: "Item master & inventory management" },
    { name: "Parties", description: "Customer & supplier management" },
    { name: "Invoices", description: "Invoice lifecycle management" },
    { name: "Receipts", description: "Receipts (REC-…): money-in, allocations to invoices, PDF" },
    {
      name: "Payments",
      description: "Outbound payments (vouchers): sale-return refund, party payment, expense; PDF",
    },
    { name: "Tax", description: "GST tax reports" },
    { name: "Reports", description: "Business reports & analytics" },
    { name: "Credit Notes", description: "Credit note management for finalized invoices" },
    { name: "Audit", description: "Audit trail & activity logs (OWNER only)" },
  ],
  paths: swaggerPaths,
};

export default swaggerDefinition;
