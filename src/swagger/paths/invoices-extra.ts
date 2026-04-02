import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsInvoicesExtra = {
  "/api/invoices/{invoiceId}/mark-sent": {
    post: {
      summary: "Mark invoice as sent (idempotent per day)",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        { $ref: "#/components/parameters/IdempotencyKey" },
      ],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/MarkInvoiceCommunication" },
          },
        },
      },
      responses: {
        "200": {
          description: "Invoice communication recorded (or existing record for today)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceCommunication"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/invoices/{invoiceId}/mark-reminder": {
    post: {
      summary: "Mark invoice reminder as sent (idempotent per day)",
      tags: ["Invoices"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        { $ref: "#/components/parameters/IdempotencyKey" },
      ],
      requestBody: {
        required: false,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/MarkInvoiceCommunication" },
          },
        },
      },
      responses: {
        "200": {
          description: "Invoice communication recorded (or existing record for today)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceCommunication"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/invoices/{invoiceId}/communications": {
    get: {
      summary: "Get invoice communication status",
      description:
        "Returns the latest communication markers (SENT, REMINDER) and whether they were marked today. Used to show sent/reminder state in the UI.",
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
          description: "Communication status (e.g. last sent/reminder action and date)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceCommunicationsStatusData"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/invoices/{invoiceId}/pdf": {
    get: {
      summary: "Get invoice PDF download URL",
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
          description: "PDF download URL (signed Supabase Storage URL when available)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoicePdfDownloadData"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;
