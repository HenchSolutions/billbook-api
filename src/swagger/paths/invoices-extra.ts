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
            "application/json": { schema: { $ref: "#/components/schemas/InvoiceCommunication" } },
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
            "application/json": { schema: { $ref: "#/components/schemas/InvoiceCommunication" } },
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
              schema: {
                type: "object" as const,
                properties: {
                  sent: {
                    type: "object" as const,
                    nullable: true,
                    properties: {
                      action: { type: "string" as const, example: "SENT" },
                      channel: { type: "string" as const },
                      actionDate: { type: "string" as const, format: "date" },
                      isToday: { type: "boolean" as const },
                    },
                  },
                  reminder: {
                    type: "object" as const,
                    nullable: true,
                    properties: {
                      action: { type: "string" as const, example: "REMINDER" },
                      channel: { type: "string" as const },
                      actionDate: { type: "string" as const, format: "date" },
                      isToday: { type: "boolean" as const },
                    },
                  },
                },
              },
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
              schema: {
                type: "object" as const,
                properties: {
                  invoiceId: { type: "integer" as const },
                  invoiceNumber: { type: "string" as const, example: "INV-000001" },
                  downloadUrl: {
                    type: "string" as const,
                    nullable: true,
                    description:
                      "Signed download URL (time-limited). Null if storage is not configured.",
                  },
                  format: { type: "string" as const, example: "pdf" },
                  filename: {
                    type: "string" as const,
                    example: "INV-000001.pdf",
                    description:
                      "Suggested filename when saving the PDF (e.g. for download attribute).",
                  },
                  generatedAt: {
                    type: "string" as const,
                    format: "date-time",
                    nullable: true,
                    description:
                      "ISO timestamp when the URL was generated. Null if storage is not configured.",
                  },
                  message: {
                    type: "string" as const,
                    nullable: true,
                    description: "Present when storage is not configured.",
                  },
                },
              },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;
