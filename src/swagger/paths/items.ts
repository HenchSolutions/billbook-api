import { ITEM_TYPES } from "../../constants/index.js";

export const swaggerPathsItems = {
  "/api/items": {
    post: {
      summary: "Create a new item (item master)",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateItem" } },
        },
      },
      responses: {
        "201": {
          description: "Item created",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Item" } } },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    get: {
      summary: "List all items",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "categoryId",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Filter by category",
        },
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" },
          description: "Search by item name, description, category, HSN or SAC (case-insensitive)",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Page size",
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Skip N items",
        },
        {
          name: "includeInactive",
          in: "query" as const,
          schema: { type: "string", enum: ["true", "1"] },
          description:
            "Pass true or 1 to include inactive items (they appear only here, not in stock/invoices).",
        },
      ],
      responses: {
        "200": {
          description: "List of items (use includeInactive=true to see inactive items)",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  items: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Item" },
                  },
                  count: { type: "integer" as const },
                  total: {
                    type: "integer" as const,
                    description: "Total matching items (for pagination)",
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/items/units": {
    get: {
      summary: "List units for item dropdown (predefined + business custom)",
      description:
        "Returns units for create/edit item: STOCK (nos, kg, litre, etc.) and SERVICE (hr, day, project, task). Optional query type=STOCK|SERVICE to filter. Predefined units are shared; businesses can add custom units.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "type",
          in: "query" as const,
          schema: { type: "string" as const, enum: ITEM_TYPES },
          description: "Filter by unit type",
        },
      ],
      responses: {
        "200": {
          description: "units: [{ id, value, label, type }], count",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const },
                  data: {
                    type: "object" as const,
                    properties: {
                      units: {
                        type: "array" as const,
                        items: { $ref: "#/components/schemas/Unit" },
                      },
                      count: { type: "integer" as const },
                    },
                  },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    post: {
      summary: "Create a custom unit (OWNER only)",
      description:
        "Add a unit for this business. Value must be unique (not same as any predefined or existing custom unit).",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateUnit" } },
        },
      },
      responses: {
        "201": {
          description: "Unit created",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const },
                  data: { $ref: "#/components/schemas/Unit" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "409": { description: "A unit with this value already exists" },
      },
    },
  },
  "/api/items/units/{unitId}": {
    put: {
      summary: "Update a custom unit (OWNER only)",
      description: "Update value, label, or type. Predefined units (shared) cannot be updated.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "unitId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      requestBody: {
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateUnit" } },
        },
      },
      responses: {
        "200": {
          description: "Unit updated",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const },
                  data: { $ref: "#/components/schemas/Unit" },
                },
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "A unit with this value already exists" },
      },
    },
    delete: {
      summary: "Delete a custom unit (OWNER only)",
      description: "Remove a custom unit. Predefined units cannot be deleted.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "unitId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": { description: "Unit deleted" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/categories": {
    post: {
      summary: "Create a category",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateCategory" } },
        },
      },
      responses: {
        "201": {
          description: "Category created",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Category" } } },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "409": { description: "Category name already exists for this business" },
      },
    },
    get: {
      summary: "List all categories for the business",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" as const },
          description: "Search by category name (case-insensitive)",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer" as const, default: 500 },
          description: "Max number of categories to return",
        },
      ],
      responses: {
        "200": {
          description: "List of categories",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  categories: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Category" },
                  },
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
  "/api/items/categories/{categoryId}": {
    get: {
      summary: "Get category by ID",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "categoryId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": {
          description: "Category",
          content: { "application/json": { schema: { $ref: "#/components/schemas/Category" } } },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update category",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "categoryId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateCategory" } },
        },
      },
      responses: {
        "200": { description: "Category updated" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Category name already exists" },
      },
    },
    delete: {
      summary: "Delete category (OWNER only)",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "categoryId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": { description: "Category deleted" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/{itemId}": {
    get: {
      summary: "Get item by ID with current stock",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Item details with current stock information",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ItemDetail" } },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update item",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateItem" },
            description: "Partial item fields. Send isActive: true|false to activate/deactivate.",
          },
        },
      },
      responses: {
        "200": { description: "Item updated (including isActive for activate/deactivate)" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      summary: "Deactivate item",
      description:
        "Requires OWNER role. Sets item inactive (same as PUT with isActive: false). Inactive items stay in item list only; use PUT with isActive: true to reactivate.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": { description: "Item deleted" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/stock": {
    get: {
      summary:
        "List stock with search (name, description, category, HSN, SAC), category filter, pagination; summary: stockValue (totalItems, totalQuantity, totalAmount, totalPurchasedValue), lowStock (totalItems, totalQuantity)",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "categoryId",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Filter by category",
        },
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" },
          description: "Search by item name, description, category, HSN or SAC (case-insensitive)",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer", default: 50 },
          description: "Page size (max 200)",
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer", default: 0 },
          description: "Pagination offset",
        },
      ],
      responses: {
        "200": {
          description: "Stock list with full item master details",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StockListResponse" },
            },
          },
        },
      },
    },
  },
  "/api/items/stock-entries": {
    post: {
      summary:
        "Create stock entry (purchase/batch or service rate). STOCK: quantity immutable, adds to inventory. SERVICE: store selling price/rate only (e.g. qty 1, unit hr, sellingPrice 12); no inventory.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateStockEntry" } },
        },
      },
      responses: {
        "201": {
          description: "Stock entry created",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/StockEntry" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    get: {
      summary:
        "List stock entries (stock-wise: each batch with item/category). Filters and pagination.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Filter by item",
        },
        {
          name: "categoryId",
          in: "query" as const,
          schema: { type: "integer" },
          description: "Filter by category",
        },
        {
          name: "search",
          in: "query" as const,
          schema: { type: "string" },
          description: "Search by item name, description, category, HSN or SAC (case-insensitive)",
        },
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer", default: 50 },
          description: "Page size (max 200)",
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer", default: 0 },
          description: "Pagination offset",
        },
      ],
      responses: {
        "200": {
          description: "Stock entries with full item master details",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/StockEntriesListResponse" },
            },
          },
        },
      },
    },
  },
  "/api/items/stock-entries/{entryId}": {
    get: {
      summary: "Get stock entry by ID",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "entryId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": {
          description: "Stock entry",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/StockEntry" } },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update stock entry details",
      description:
        "Update purchaseDate, sellingPrice, purchasePrice, or supplierId for an existing stock entry. Quantity cannot be edited.",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "entryId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateStockEntry" } },
        },
      },
      responses: {
        "200": {
          description: "Stock entry updated",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/StockEntry" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/{itemId}/stock-entries": {
    get: {
      summary: "List stock entries for an item",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "itemId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": { description: "entries: StockEntry[], count" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/{itemId}/adjust-stock": {
    post: {
      summary: "Adjust stock for an item (OWNER only)",
      description:
        "Requires OWNER role. Quantity bounded to ±10,000. Reason is mandatory. Optional body field stockEntryId attributes the adjustment to a specific batch. Audit log records before/after stock quantities. Response is the created ledger movement (referenceType/referenceId set when stockEntryId was provided).",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/StockAdjustment" } },
        },
      },
      responses: {
        "201": {
          description:
            "Stock movement created (id, itemId, movementType ADJUSTMENT, quantity, referenceId, referenceType: STOCK_ENTRY when stockEntryId was sent, else ADJUSTMENT; notes, createdBy, createdAt)",
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/items/{itemId}/ledger": {
    get: {
      summary: "Get stock ledger for an item",
      tags: ["Items"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "itemId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": { description: "Stock ledger entries" },
      },
    },
  },
} as const;
