import { PARTY_TYPES, REPORT_FORMATS } from "../../constants/index.js";
import {
  successEnvelope,
  successEnvelopeData,
  successEnvelopeNullData,
} from "../success-envelope.js";

const partyStatementEnvelope = successEnvelopeData({
  type: "object" as const,
  oneOf: [
    { $ref: "#/components/schemas/PartyStatement" },
    { $ref: "#/components/schemas/PartyStatementPdf" },
  ],
});

export const swaggerPathsParties = {
  "/api/parties": {
    post: {
      summary: "Create a new party (customer/supplier)",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/CreateParty" } } },
      },
      responses: {
        "201": {
          description: "Party created",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Party") },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
    get: {
      summary: "List all parties",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "type",
          in: "query" as const,
          schema: { type: "string" as const, enum: PARTY_TYPES },
        },
        {
          name: "includeInactive",
          in: "query" as const,
          schema: { type: "boolean" as const },
          description: "Pass true to include inactive parties.",
        },
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" as const },
          description:
            "Search by name, email, phone, GSTIN, address, city or state (case-insensitive)",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer" as const, default: 100 },
          description: "Page size (max 200)",
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer" as const, default: 0 },
          description: "Skip N items",
        },
      ],
      responses: {
        "200": {
          description: "List of parties",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartiesListData"),
            },
          },
        },
      },
    },
  },
  "/api/parties/{partyId}/consignees": {
    get: {
      summary: "List delivery / consignee addresses for a party",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Consignee list",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartyConsigneesListData"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    post: {
      summary: "Add a consignee / delivery address",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreatePartyConsignee" } },
        },
      },
      responses: {
        "201": {
          description: "Consignee created",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartyConsignee"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/parties/{partyId}/consignees/{consigneeId}": {
    put: {
      summary: "Update a consignee / delivery address",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        {
          name: "consigneeId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdatePartyConsignee" } },
        },
      },
      responses: {
        "200": {
          description: "Consignee updated",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartyConsignee"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      summary: "Remove a consignee / delivery address",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        {
          name: "consigneeId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Deleted (`data` is null)",
          content: {
            "application/json": { schema: successEnvelopeNullData() },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/parties/{partyId}": {
    get: {
      summary: "Get party by ID",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Party details",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Party") },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update party",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: { "application/json": { schema: { $ref: "#/components/schemas/CreateParty" } } },
      },
      responses: {
        "200": {
          description: "Party updated",
          content: {
            "application/json": { schema: successEnvelope("#/components/schemas/Party") },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },

  "/api/parties/{partyId}/ledger": {
    get: {
      summary: "Get party ledger (append-only)",
      description:
        "Requires any of `party.ledger.customer.view`, `party.ledger.vendor.view`, or legacy `party.ledger.view`.",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Party ledger",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartyLedger"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/parties/balances": {
    get: {
      summary: "Get current balances of several parties",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "ids",
          in: "query" as const,
          required: true,
          description: "1 to 200 party ids separated by commas",
          schema: { type: "string" as const, example: "1,2,3" },
        },
      ],
      responses: {
        "200": { description: "balances: [{ partyId, currentBalance }]" },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
  "/api/parties/{partyId}/balance": {
    get: {
      summary: "Get party balance (receivable vs advance)",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Party balance",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PartyBalance"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/parties/{partyId}/payments": {
    post: {
      summary: "Record party advance (creates receipt, no invoice allocation)",
      description:
        "Creates a **receipt** for the party with the full amount **unallocated**. Tag to invoices later via `PUT /api/receipts/{receiptId}/allocations`. Party ledger credits on receipt total.",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        { $ref: "#/components/parameters/IdempotencyKey" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RecordPayment" } },
        },
      },
      responses: {
        "201": {
          description: "Advance payment recorded",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/AdvancePayment"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/parties/{partyId}/statement": {
    get: {
      summary: "Get party statement (JSON) or generate PDF",
      description:
        "Requires `party.statement.view`. Query params: startDate/endDate as YYYY-MM-DD (optional). format=json|pdf. When format=pdf, response contains downloadUrl metadata.",
      tags: ["Parties"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "partyId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
        {
          name: "startDate",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, format: "date", example: "2026-01-01" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, format: "date", example: "2026-01-31" },
        },
        {
          name: "format",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, enum: REPORT_FORMATS, default: "json" },
        },
      ],
      responses: {
        "200": {
          description: "Party statement (`data` is PartyStatement or PartyStatementPdf)",
          content: {
            "application/json": {
              schema: partyStatementEnvelope,
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;
