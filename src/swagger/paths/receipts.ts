import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsReceipts = {
  "/api/receipts": {
    post: {
      summary: "Create receipt (optional invoice allocations)",
      description:
        "Requires `receipt.create`. Money-in for a party. Optional `allocations` tag amounts to FINAL invoices of that party. Optional `openingBalanceSettlementAmount` tags part of the receipt against customer **debit** opening (sum of invoice allocations + opening tag ≤ total). Ledger credits receipt total once — opening tags are reporting/caps only.",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateReceiptRequest" } },
        },
      },
      responses: {
        "201": {
          description: "Receipt created",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceiptDetail"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { description: "Party or invoice not found" },
        "409": { description: "Invoice not FINAL or allocation exceeds due" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    get: {
      summary: "List receipts",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "page", in: "query" as const, schema: { type: "integer" as const, default: 1 } },
        {
          name: "pageSize",
          in: "query" as const,
          schema: { type: "integer" as const, default: 20 },
        },
        {
          name: "partyId",
          in: "query" as const,
          schema: { type: "integer" as const },
          description: "Filter by party",
        },
      ],
      responses: {
        "200": {
          description: "Paginated receipts",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceiptsListData"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/receipts/{receiptId}": {
    get: {
      summary: "Get receipt by ID",
      description:
        "Includes `openInvoicesForParty` (FINAL invoices with balance) for allocation UI.",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "receiptId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Receipt detail",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceiptDetailWithOpenInvoices"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/receipts/{receiptId}/allocations": {
    put: {
      summary: "Replace receipt allocations",
      description:
        "Sets all invoice tags for this receipt and optional opening-balance settlement tag. Updates invoice `paid_amount`. Sum of invoice allocations + `openingBalanceSettlementAmount` must not exceed receipt total. Omit `openingBalanceSettlementAmount` to keep the current tag.",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "receiptId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/SetReceiptAllocationsRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Allocations updated (includes openInvoicesForParty)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceiptDetailWithOpenInvoices"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Target invoice not FINAL" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/receipts/{receiptId}/cancel": {
    post: {
      summary: "Cancel a receipt",
      description:
        "Owner only. Reverses the party ledger entry and removes its allocations; the receipt stays listed with `cancelledAt`.",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "receiptId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": { description: "Cancelled" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Already cancelled" },
      },
    },
  },
  "/api/receipts/{receiptId}/pdf": {
    get: {
      summary: "Get receipt PDF (signed URL)",
      description:
        "Requires `receipt.pdf`. Generates/uploads PDF when needed. Returns signed `downloadUrl` when storage is configured.",
      tags: ["Receipts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "receiptId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "PDF metadata",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PdfSignedUrlResponse"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
} as const;
