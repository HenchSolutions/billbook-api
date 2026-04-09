import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsInvoicesExtra = {
  "/api/invoices/{invoiceId}/mark-sent": {
    post: {
      summary: "Notify party — invoice shared (WhatsApp path)",
      description:
        "Builds the same plain-text summary as the payment reminder email and records **SENT** + **WHATSAPP** for today. WhatsApp provider is not wired yet (`delivery.outcome` = `skipped_integration_pending`); `messagePreview` is what will be sent once integrated. Requires party or consignee **phone**. **Final** invoice only.",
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
            schema: { $ref: "#/components/schemas/MarkInvoicePartyNotification" },
          },
        },
      },
      responses: {
        "200": {
          description: "Communication row + delivery outcome (idempotent per day per invoice)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoicePartyNotificationResult"),
            },
          },
        },
        "400": {
          description: "No phone on party or consignee",
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Invoice not finalized or cancelled" },
      },
    },
  },
  "/api/invoices/{invoiceId}/mark-reminder": {
    post: {
      summary: "Notify party — payment reminder (email)",
      description:
        "Sends an HTML payment reminder to the invoice **party email**, or **consignee email** if the party has no email. Records **REMINDER** + **EMAIL** for today. Requires SMTP env vars. **Final** invoice only.",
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
            schema: { $ref: "#/components/schemas/MarkInvoicePartyNotification" },
          },
        },
      },
      responses: {
        "200": {
          description: "Communication row + delivery outcome (idempotent per day per invoice)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoicePartyNotificationResult"),
            },
          },
        },
        "400": {
          description: "No email on party or consignee",
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Invoice not finalized or cancelled" },
        "503": { description: "SMTP misconfigured or send failed" },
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
