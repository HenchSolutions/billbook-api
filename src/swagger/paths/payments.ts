import { OUTBOUND_PAYMENT_CATEGORIES } from "../../constants/index.js";

export const swaggerPathsPayments = {
  "/api/payments/outbound": {
    post: {
      summary: "Record outbound payment (voucher)",
      description:
        "**SALE_RETURN_REFUND** — partyId + invoiceId required (debits party ledger). **PARTY_PAYMENT** — partyId required. **EXPENSE** — payeeName required. Generates payment number (e.g. PAY-…).",
      tags: ["Payments"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateOutboundPaymentRequest" },
          },
        },
      },
      responses: {
        "201": {
          description: "Outbound payment recorded",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/OutboundPayment" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    get: {
      summary: "List outbound payments",
      tags: ["Payments"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "page", in: "query" as const, schema: { type: "integer" as const, default: 1 } },
        {
          name: "pageSize",
          in: "query" as const,
          schema: { type: "integer" as const, default: 20 },
        },
        {
          name: "category",
          in: "query" as const,
          schema: { type: "string" as const, enum: OUTBOUND_PAYMENT_CATEGORIES },
        },
        { name: "partyId", in: "query" as const, schema: { type: "integer" as const } },
      ],
      responses: {
        "200": {
          description: "Paginated outbound payments",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  payments: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/OutboundPayment" },
                  },
                  page: { type: "integer" as const },
                  pageSize: { type: "integer" as const },
                  count: { type: "integer" as const },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/payments/outbound/{paymentId}/pdf": {
    get: {
      summary: "Get outbound payment voucher PDF (signed URL)",
      tags: ["Payments"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "paymentId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "PDF metadata",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/PdfSignedUrlResponse" } },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
} as const;
