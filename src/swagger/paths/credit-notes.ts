import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsCreditNotes = {
  "/api/credit-notes": {
    post: {
      summary: "Create a credit note",
      description:
        "Issue a credit note against a finalized invoice. The total credit notes for an invoice cannot exceed its total amount.",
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
          description: "Credit note created",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNote"),
            },
          },
        },
        "400": {
          description: "Validation error (invoice not finalized, amount exceeds total, etc.)",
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
          description: "Filter credit notes by invoice",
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
  "/api/credit-notes/{creditNoteId}": {
    get: {
      summary: "Get credit note by ID",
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
              schema: successEnvelope("#/components/schemas/CreditNote"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      summary: "Delete a draft credit note",
      description: "Requires OWNER role. Only DRAFT credit notes can be deleted.",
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
        "400": { description: "Cannot delete finalized credit note" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/credit-notes/{creditNoteId}/finalize": {
    post: {
      summary: "Finalize a credit note",
      description:
        "Requires OWNER role. Locks the credit note. Re-validates that total credited amount does not exceed invoice total. If affectsInventory, posts stock RETURN lines for the linked sale invoice.",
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
          description: "Credit note finalized",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNote"),
            },
          },
        },
        "400": { description: "Already finalized or amount exceeds invoice total" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;
