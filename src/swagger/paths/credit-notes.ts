import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsCreditNotes = {
  "/api/credit-notes": {
    post: {
      summary: "Create a credit note",
      description:
        "Issue a credit note against a finalized SALE_INVOICE or SALE_RETURN (e.g. refund owed on a sale return). Posts party ledger immediately. Total credit notes per source invoice cannot exceed that invoice total. Allocate to finalized sale invoices with PUT /credit-notes/{id}/allocations (like receipts).",
      tags: ["Credit Notes"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateCreditNote" } },
        },
      },
      responses: {
        "201": {
          description: "Credit note created (active)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNoteDetail"),
            },
          },
        },
        "400": {
          description:
            "Validation error (invoice not finalized, wrong type, amount exceeds total, etc.)",
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { description: "Invoice not found" },
      },
    },
    get: {
      summary: "List credit notes",
      description: "Optionally filter by invoiceId",
      tags: ["Credit Notes"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "invoiceId",
          in: "query" as const,
          schema: { type: "integer" as const },
          description: "Filter credit notes by source invoice",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer" as const },
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "List of credit notes",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNotesListData"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/credit-notes/{creditNoteId}/allocations": {
    put: {
      summary: "Set credit note allocations",
      description:
        "Replace all allocations for this credit note. Sum of allocations must not exceed the credit note amount. Updates paid_amount on target finalized SALE_INVOICE rows (same party as the credit note source invoice).",
      tags: ["Credit Notes"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "creditNoteId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/SetCreditNoteAllocations" } },
        },
      },
      responses: {
        "200": {
          description: "Allocations updated",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNoteDetail"),
            },
          },
        },
        "400": { description: "Allocations exceed credit note total or invoice due" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Conflict" },
      },
    },
  },
  "/api/credit-notes/{creditNoteId}": {
    get: {
      summary: "Get credit note by ID",
      description:
        "Includes allocations, allocated/unallocated amounts, and open sale invoices for the party.",
      tags: ["Credit Notes"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "creditNoteId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Credit note details",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNoteDetail"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      summary: "Delete a credit note",
      description:
        "Requires OWNER role. Only allowed when the credit note has no allocations; reverses the party ledger credit from creation.",
      tags: ["Credit Notes"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "creditNoteId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Credit note deleted",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNote"),
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Credit note has allocations; clear them first" },
      },
    },
  },
} as const;
