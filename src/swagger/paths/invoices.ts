import { INVOICE_STATUSES, INVOICE_TYPES } from "../../constants/index.js";
import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsInvoices = {
  "/api/invoices": {
    post: {
      summary: "Create a new invoice",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateInvoice" } },
        },
      },
      responses: {
        "201": {
          description: "Invoice created",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Invoice") },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { description: "Party or stock entry not found" },
      },
    },
    get: {
      summary: "List invoices with optional filters",
      description:
        "Sorted by **createdAt** descending (newest first), then by id. Date filtering uses an inclusive YYYY-MM-DD range and requires both startDate and endDate together.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "status",
          in: "query" as const,
          schema: { type: "string" as const, enum: INVOICE_STATUSES },
        },
        {
          name: "invoiceType",
          in: "query" as const,
          schema: { type: "string" as const, enum: INVOICE_TYPES },
        },
        {
          name: "partyId",
          in: "query" as const,
          schema: { type: "integer" as const },
        },
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" as const },
          description: "Search by invoice number or party name (case-insensitive)",
        },
        {
          name: "startDate",
          in: "query" as const,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          schema: { type: "string" as const, format: "date" },
        },
        { name: "page", in: "query" as const, schema: { type: "integer" as const, default: 1 } },
        {
          name: "pageSize",
          in: "query" as const,
          schema: { type: "integer" as const, default: 20 },
        },
      ],
      responses: {
        "200": {
          description: "Paginated list of invoices",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoicesListData"),
            },
          },
        },
      },
    },
  },
  "/api/invoices/next-number": {
    get: {
      summary: "Preview next invoice number (FY-scoped)",
      description:
        "Returns the next document number for the current or given financial year, using the prefix and sequence for the requested invoice type in business settings. Same numbering as when creating a draft of that type.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "financialYear",
          in: "query" as const,
          schema: { type: "string" as const, example: "2025-2026" },
          description: "Format YYYY-YYYY. Omit to derive from invoiceDate or today.",
        },
        {
          name: "invoiceDate",
          in: "query" as const,
          schema: { type: "string" as const },
          description: "ISO datetime or YYYY-MM-DD; used when financialYear is omitted.",
        },
        {
          name: "invoiceType",
          in: "query" as const,
          schema: {
            type: "string" as const,
            enum: ["SALE_INVOICE", "SALE_RETURN", "PURCHASE_INVOICE", "PURCHASE_RETURN"],
            default: "SALE_INVOICE",
          },
          description: "Which document type to preview (defaults to SALE_INVOICE).",
        },
      ],
      responses: {
        "200": {
          description: "Next number preview",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceNextNumberData"),
            },
          },
        },
      },
    },
  },
  "/api/invoices/next": {
    get: {
      summary: "Preview next invoice number (alias of /next-number)",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "financialYear",
          in: "query" as const,
          schema: { type: "string" as const },
        },
        {
          name: "invoiceDate",
          in: "query" as const,
          schema: { type: "string" as const },
        },
        {
          name: "invoiceType",
          in: "query" as const,
          schema: {
            type: "string" as const,
            enum: ["SALE_INVOICE", "SALE_RETURN", "PURCHASE_INVOICE", "PURCHASE_RETURN"],
          },
        },
      ],
      responses: {
        "200": {
          description: "Same as GET /api/invoices/next-number",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceNextNumberData"),
            },
          },
        },
      },
    },
  },
  "/api/invoices/{invoiceId}": {
    get: {
      summary: "Get invoice with items & payments",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Invoice with items and payments",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceDetail"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update a draft invoice",
      description:
        "Only DRAFT invoices can be updated. Finalized and cancelled invoices are immutable. Send `items` (same shape as create invoice) to replace all line items; totals and taxes are recalculated. Header fields (party, dates, notes, discounts, round-off, invoice type) can be updated alone or together with `items`.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateInvoice" } },
        },
      },
      responses: {
        "200": {
          description: "Invoice updated",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Invoice") },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": {
          description: "Cannot modify finalized or cancelled invoices",
        },
      },
    },
    delete: {
      summary: "Cancel/delete an invoice",
      description:
        "Requires OWNER role. DRAFT invoices are cancelled directly. **Body:** `reason` (required, 3–2000 chars). FINAL invoices cannot be deleted — issue a credit note instead.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CancelInvoice" },
          },
        },
      },
      responses: {
        "200": {
          description: "Invoice cancelled",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Invoice") },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Cannot cancel finalized invoice — use credit notes" },
      },
    },
  },
  "/api/invoices/{invoiceId}/finalize": {
    post: {
      summary: "Finalize a draft invoice (OWNER only, idempotent)",
      description:
        "Requires OWNER role. Requires `Idempotency-Key` header (returns 400 without it). Changes status to FINAL and makes the invoice immutable. **Stock:** `SALE_INVOICE` deducts stock; `SALE_RETURN` adds stock back; `PURCHASE_INVOICE` creates inventory batches for catalog lines; `PURCHASE_RETURN` removes stock from linked batches (requires `stockEntryId` on lines for STOCK items). **Idempotent:** if the invoice is already FINAL, returns the existing invoice without duplicate side effects.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        {
          name: "Idempotency-Key",
          in: "header" as const,
          required: true,
          schema: { type: "string" as const, format: "uuid" },
          description:
            "Required for finalization. Prevents duplicate stock deductions on network retries. 24-hour TTL.",
        },
      ],
      responses: {
        "200": {
          description: "Invoice finalized (or already finalized — idempotent response)",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Invoice") },
          },
        },
        "400": {
          description: "Missing Idempotency-Key header or validation error",
        },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": {
          description:
            "Only DRAFT invoices can be finalized, or insufficient stock for SALE_INVOICE / PURCHASE_RETURN lines",
        },
      },
    },
  },
  "/api/invoices/{invoiceId}/payments": {
    post: {
      summary: "Record payment on invoice (receipt + allocation)",
      description:
        "Creates a **receipt** for the invoice’s party. Applies up to the invoice **due** to this invoice; any excess remains **unallocated** on the same receipt (usable via allocations API).",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RecordPayment" } },
        },
      },
      responses: {
        "201": {
          description: "Receipt created; allocation to this invoice (if any)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoicePaymentRecorded"),
            },
          },
        },
        "400": {
          description: "Validation error, already fully paid, or amount/party mismatch",
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": {
          description: "Invoice not FINAL or cancelled — payment not allowed",
        },
      },
    },
  },
  "/api/invoices/{invoiceId}/supplier-payments": {
    post: {
      summary: "Record supplier payment on purchase invoice (outbound voucher)",
      description:
        "Creates a **PARTY_PAYMENT** outbound voucher against the vendor (party). **Amount** must be greater than zero and must not exceed **total − paid_amount** on the bill; call repeatedly for partial payments. For payments not tied to a specific bill, use **POST /api/payments/outbound** with `category: PARTY_PAYMENT` and omit `invoiceId`.",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RecordPayment" } },
        },
      },
      responses: {
        "201": {
          description: "Outbound payment created; purchase invoice paid_amount updated",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceSupplierPaymentRecorded"),
            },
          },
        },
        "400": {
          description:
            "Not a PURCHASE_INVOICE, validation error, already fully paid, or amount over balance due",
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": {
          description: "Invoice not FINAL or cancelled — supplier payment not allowed",
        },
      },
    },
  },
} as const;
