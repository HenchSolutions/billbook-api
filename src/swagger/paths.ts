import {
  INVOICE_STATUSES,
  INVOICE_TYPES,
  ITEM_TYPES,
  OUTBOUND_PAYMENT_CATEGORIES,
  PARTY_TYPES,
  REPORT_FORMATS,
} from "../constants/index.js";

export const swaggerPaths = {
  "/api/health": {
    get: {
      summary: "Health check",
      tags: ["Health"],
      responses: {
        "200": {
          description: "Service is healthy",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  status: { type: "string" as const, example: "ok" },
                  timestamp: { type: "string" as const, format: "date-time" },
                },
              },
            },
          },
        },
      },
    },
  },

  // ── Auth ──────────────────────────────────────────────
  "/api/auth/signup/request-otp": {
    post: {
      summary: "Request signup OTP",
      description: "Sends a 6-digit OTP to the provided email for signup verification.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RequestSignupOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP sent successfully",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/OtpRequestResponse" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "409": { description: "User already exists" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/signup/verify-otp": {
    post: {
      summary: "Verify signup OTP and register user",
      description: "Verifies signup OTP, creates user + business, and returns tokens.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/VerifySignupOtpRequest" } },
        },
      },
      responses: {
        "201": {
          description: "User registered successfully",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VerifyOtpAuthResponse" },
            },
          },
        },
        "400": { description: "Invalid or expired OTP" },
        "409": { description: "User already exists" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/login/request-otp": {
    post: {
      summary: "Request login OTP",
      description: "Sends a 6-digit OTP to the user email after org membership validation.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RequestLoginOtpRequest" } },
        },
      },
      responses: {
        "200": {
          description: "OTP sent successfully",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/OtpRequestResponse" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { description: "Invalid credentials" },
        "403": { description: "User does not have access to this organization" },
        "404": { description: "Organization not found" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/login/verify-otp": {
    post: {
      summary: "Verify login OTP and sign in",
      description: "Verifies login OTP and returns access + refresh tokens.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/VerifyLoginOtpRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Login successful",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VerifyOtpAuthResponse" },
            },
          },
        },
        "400": { description: "Invalid or expired OTP" },
        "401": { description: "Invalid credentials" },
        "403": { description: "User does not have access to this organization" },
        "404": { description: "Organization not found" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/request-otp": {
    post: {
      summary: "Request password reset OTP",
      description:
        "Requests a 6-digit OTP for password reset. **400** with the same error when the organization code is unknown, the email is not registered (or inactive), or the user is not a member of that organization — message: email **or** organization code is incorrect (does not say which). **200** only after an OTP email is successfully sent.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RequestPasswordResetOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP emailed; same response shape as other OTP request endpoints",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PasswordResetOtpRequestResponse" },
            },
          },
        },
        "400": {
          description:
            "Invalid email/org/membership (unified `PASSWORD_RESET_FAILED`: *The email or organization code is incorrect.*), validation error, or email delivery failed (different message for send failure).",
        },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/verify-otp": {
    post: {
      summary: "Verify password reset OTP",
      description: "Verifies OTP and returns a short-lived resetToken (no auto-login).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/VerifyPasswordResetOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP verified; resetToken issued",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/VerifyPasswordResetOtpResponse" },
            },
          },
        },
        "400": {
          description:
            "Same error for wrong OTP, expired OTP, wrong email, wrong organization code, or user not in org: message states email/organization/verification code may be wrong; `details.code` is `PASSWORD_RESET_FAILED`.",
        },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/reset": {
    post: {
      summary: "Reset password",
      description: "Sets new password using resetToken (no auto-login).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/ResetPasswordRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Password reset successfully",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ResetPasswordResponse" },
            },
          },
        },
        "400": { description: "Invalid or expired reset token" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/refresh-token": {
    post: {
      summary: "Refresh JWT tokens (rotation)",
      description:
        "Rotates refresh tokens on every use. The server stores a SHA-256 hash in the database — only one active refresh token per user exists at any time. If a previously-rotated token is reused the server revokes all tokens for the user as a security precaution (token reuse detection).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RefreshTokenRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Tokens rotated successfully. Previous refresh token is now invalid.",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: { tokens: { $ref: "#/components/schemas/TokenPair" } },
              },
            },
          },
        },
        "401": {
          description:
            "Invalid or expired refresh token, or token reuse detected (all tokens revoked)",
        },
      },
    },
  },
  "/api/auth/logout": {
    post: {
      summary: "Logout (server-side token invalidation)",
      description:
        "Invalidates the user's refresh token hash in the database. The access token remains valid until it expires (short-lived). Client should also discard both tokens locally.",
      tags: ["Auth"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Logged out — refresh token invalidated server-side",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const, example: true },
                  message: {
                    type: "string" as const,
                    example: "Logged out successfully. Please discard your tokens.",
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
  "/api/auth/me": {
    get: {
      summary: "Get current authenticated user",
      tags: ["Auth"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Current user info",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/CurrentUser" } },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },

  // ── Business ─────────────────────────────────────────
  "/api/business/profile": {
    get: {
      summary: "Get business profile",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Business profile",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/BusinessProfile" } },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      summary: "Update business profile",
      description: "Requires OWNER role",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateBusinessProfile" } },
        },
      },
      responses: {
        "200": { description: "Profile updated" },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/settings": {
    get: {
      summary: "Get business document settings (effective values)",
      description:
        "Invoice/receipt/outbound prefixes & sequence baselines, optional default due days, FY month for numbering. Any authenticated business member.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Effective settings (merged with defaults / business profile)",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/BusinessSettings" } },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      summary: "Update business document settings (partial)",
      description:
        "OWNER only. Send at least one field. Use `null` to clear an override (prefix → default INV/REC/PAY; sequence → 1; defaultDueDays → off; financialYearStartMonth → use business profile).",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateBusinessSettings" } },
        },
      },
      responses: {
        "200": {
          description: "Updated effective settings",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/BusinessSettings" } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/users": {
    get: {
      summary: "List business users",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": { description: "List of business users" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/business/dashboard": {
    get: {
      summary: "Get business dashboard metrics",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description:
            "Dashboard metrics with revenue trends, top items, customers, and recent activity",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { $ref: "#/components/schemas/DashboardMetrics" },
                  message: { type: "string", example: "Dashboard data retrieved successfully" },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },

  // ── Items ─────────────────────────────────────────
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

  // ── Parties ──────────────────────────────────────────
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
          content: { "application/json": { schema: { $ref: "#/components/schemas/Party" } } },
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
              schema: {
                type: "object" as const,
                properties: {
                  parties: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Party" },
                  },
                  count: { type: "integer" as const },
                },
              },
            },
          },
        },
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
          content: { "application/json": { schema: { $ref: "#/components/schemas/Party" } } },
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
        "200": { description: "Party updated" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },

  "/api/parties/{partyId}/ledger": {
    get: {
      summary: "Get party ledger (append-only)",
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
              schema: { $ref: "#/components/schemas/PartyLedger" },
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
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
              schema: { $ref: "#/components/schemas/PartyBalance" },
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
            "application/json": { schema: { $ref: "#/components/schemas/AdvancePayment" } },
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
        "Query params: startDate/endDate as YYYY-MM-DD (optional). format=json|pdf. When format=pdf, response contains downloadUrl metadata.",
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
          description: "Party statement",
          content: {
            "application/json": {
              schema: {
                oneOf: [
                  { $ref: "#/components/schemas/PartyStatement" },
                  { $ref: "#/components/schemas/PartyStatementPdf" },
                ],
              },
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },

  // ── Invoices ─────────────────────────────────────────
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
          content: { "application/json": { schema: { $ref: "#/components/schemas/Invoice" } } },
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
              schema: {
                type: "object" as const,
                properties: {
                  invoices: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Invoice" },
                  },
                  page: { type: "integer" as const },
                  pageSize: { type: "integer" as const },
                  count: {
                    type: "integer" as const,
                    description: "Total number of matching invoices (for pagination)",
                  },
                },
              },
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
        "Returns the next invoice number for the current or given financial year, using business prefix and sequence settings. Same numbering as when creating a draft.",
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
      ],
      responses: {
        "200": {
          description: "Next number preview",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const },
                  data: {
                    type: "object" as const,
                    properties: {
                      nextNumber: { type: "string" as const, example: "INV-000003" },
                      financialYear: { type: "string" as const, example: "2025-2026" },
                    },
                  },
                  message: { type: "string" as const },
                },
              },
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
      ],
      responses: {
        "200": {
          description: "Same as GET /api/invoices/next-number",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  success: { type: "boolean" as const },
                  data: {
                    type: "object" as const,
                    properties: {
                      nextNumber: { type: "string" as const },
                      financialYear: { type: "string" as const },
                    },
                  },
                },
              },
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
            "application/json": { schema: { $ref: "#/components/schemas/InvoiceDetail" } },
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
            "application/json": { schema: { $ref: "#/components/schemas/Invoice" } },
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
        "200": { description: "Invoice cancelled" },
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
        "Requires OWNER role. Requires `Idempotency-Key` header (returns 400 without it). Changes status to FINAL and makes the invoice immutable. Stock deduction and stock-availability checks apply only to `SALE_INVOICE`; other invoice types finalize without stock movement. **Idempotent:** if the invoice is already FINAL, returns the existing invoice without duplicate side effects.",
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
            "application/json": { schema: { $ref: "#/components/schemas/Invoice" } },
          },
        },
        "400": {
          description: "Missing Idempotency-Key header or validation error",
        },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": {
          description:
            "Only DRAFT invoices can be finalized, or insufficient stock is available for SALE_INVOICE lines",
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
            "application/json": { schema: { $ref: "#/components/schemas/InvoicePaymentRecorded" } },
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

  // ── Receipts (money-in) ─────────────────────────────
  "/api/receipts": {
    post: {
      summary: "Create receipt (optional invoice allocations)",
      description:
        "Money-in for a party. Optional `allocations` tag amounts to FINAL invoices of that party (sum ≤ total). Ledger credits receipt total.",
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
            "application/json": { schema: { $ref: "#/components/schemas/ReceiptDetail" } },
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
              schema: {
                type: "object" as const,
                properties: {
                  receipts: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/ReceiptSummary" },
                  },
                  page: { type: "integer" as const },
                  pageSize: { type: "integer" as const },
                  count: { type: "integer" as const, description: "Total matching receipts" },
                },
              },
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
              schema: { $ref: "#/components/schemas/ReceiptDetailWithOpenInvoices" },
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
        "Sets all invoice tags for this receipt. Updates invoice `paid_amount`. Sum of allocations must not exceed receipt total.",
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
              schema: { $ref: "#/components/schemas/ReceiptDetailWithOpenInvoices" },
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
  "/api/receipts/{receiptId}/pdf": {
    get: {
      summary: "Get receipt PDF (signed URL)",
      description:
        "Generates/uploads PDF when needed. Returns signed `downloadUrl` when storage is configured.",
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
            "application/json": { schema: { $ref: "#/components/schemas/PdfSignedUrlResponse" } },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },

  // ── Outbound payments (money-out) ────────────────────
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
  "/api/tax/gst-summary": {
    get: {
      summary: "Get GST summary for a date range",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "GST summary report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/GSTSummaryReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/tax/itemized-report": {
    get: {
      summary: "Get itemized GST report",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Itemized GST report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ItemizedTaxReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/tax/gst/export": {
    get: {
      summary: "Export GST data for filing",
      description:
        "Returns GST summary + itemized invoice breakdown in export-ready JSON. Scoped by business. Maximum 12-month date range.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "GST export data with full summary and invoice breakdown",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  format: { type: "string" as const, example: "json" },
                  exportedAt: { type: "string" as const, format: "date-time" },
                  period: {
                    type: "object" as const,
                    properties: {
                      startDate: { type: "string" as const, format: "date" },
                      endDate: { type: "string" as const, format: "date" },
                    },
                  },
                  summary: { $ref: "#/components/schemas/GSTSummaryReport" },
                  invoices: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/ItemizedTaxItem" },
                  },
                  invoiceCount: { type: "integer" as const },
                },
              },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },

  // ── Business Reports ─────────────────────────────────
  "/api/reports/sales": {
    get: {
      summary: "Get sales report for a date range",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Sales report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/SalesReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/reports/sales/export": {
    get: {
      summary: "Export sales data",
      description:
        "Returns sales data with metadata in export-ready JSON format. Scoped by business. Maximum 12-month date range.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Sales export data with metadata",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  format: { type: "string" as const, example: "json" },
                  exportedAt: { type: "string" as const, format: "date-time" },
                  period: {
                    type: "object" as const,
                    properties: {
                      startDate: { type: "string" as const, format: "date" },
                      endDate: { type: "string" as const, format: "date" },
                    },
                  },
                  recordCount: { type: "integer" as const },
                  data: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/SalesReportItem" },
                  },
                  summary: {
                    type: "object" as const,
                    properties: {
                      totalInvoices: { type: "integer" as const },
                      totalAmount: { type: "string" as const },
                      totalTax: { type: "string" as const },
                      totalPaid: { type: "string" as const },
                      totalOutstanding: { type: "string" as const },
                    },
                  },
                },
              },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/reports/party-outstanding": {
    get: {
      summary: "Get outstanding balances per party",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Party outstanding balances",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PartyOutstandingReport" },
            },
          },
        },
      },
    },
  },
  "/api/reports/item-sales": {
    get: {
      summary: "Get item-wise sales report",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Item sales report",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ItemSalesReport" },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },

  // ── Subscriptions ────────────────────────────────────
  "/api/subscriptions/plans": {
    get: {
      summary: "List available subscription plans",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Available plans",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  plans: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/SubscriptionPlan" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  "/api/subscriptions/current": {
    get: {
      summary: "Get current business subscription",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      responses: { "200": { description: "Current subscription" } },
    },
  },
  "/api/subscriptions": {
    post: {
      summary: "Subscribe to a plan",
      description: "Requires OWNER role",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateSubscription" } },
        },
      },
      responses: {
        "201": { description: "Subscription created" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { description: "Plan not found" },
      },
    },
  },

  // ── Credit Notes ─────────────────────────────────────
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
            "application/json": { schema: { $ref: "#/components/schemas/CreditNote" } },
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
              schema: {
                type: "object" as const,
                properties: {
                  creditNotes: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/CreditNote" },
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
            "application/json": { schema: { $ref: "#/components/schemas/CreditNote" } },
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
        "200": { description: "Credit note deleted" },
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
        "Requires OWNER role. Locks the credit note. Re-validates that total credited amount does not exceed invoice total.",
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
            "application/json": { schema: { $ref: "#/components/schemas/CreditNote" } },
          },
        },
        "400": { description: "Already finalized or amount exceeds invoice total" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },

  // ── Alerts (business-wise, e.g. low stock) ───────────
  "/api/alerts": {
    get: {
      summary: "List alerts for the business",
      description:
        "Returns alerts (e.g. LOW_STOCK when item quantity drops below minStockThreshold). Optional ?unreadOnly=true to filter unread only.",
      tags: ["Alerts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "unreadOnly",
          in: "query" as const,
          schema: { type: "boolean" as const },
          description: "If true, return only unread alerts",
        },
      ],
      responses: {
        "200": {
          description: "List of alerts",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  alerts: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Alert" },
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
  "/api/alerts/{alertId}/read": {
    patch: {
      summary: "Mark alert as read",
      tags: ["Alerts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "alertId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": { description: "Alert marked as read" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },

  // ── Audit Logs ───────────────────────────────────────
  "/api/audit": {
    get: {
      summary: "List audit logs (paginated)",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "page", in: "query" as const, schema: { type: "integer" as const, default: 1 } },
        {
          name: "pageSize",
          in: "query" as const,
          schema: { type: "integer" as const, default: 20 },
        },
      ],
      responses: {
        "200": {
          description: "Paginated audit logs",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  logs: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/AuditLog" },
                  },
                  page: { type: "integer" as const, description: "Current page (1-indexed)" },
                  pageSize: { type: "integer" as const, description: "Items per page" },
                  count: {
                    type: "integer" as const,
                    description: "Total number of matching audit logs",
                  },
                },
              },
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/audit/by-action": {
    get: {
      summary: "Filter audit logs by action type",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "action",
          in: "query" as const,
          required: true,
          schema: {
            type: "string" as const,
            enum: ["CREATE", "UPDATE", "DELETE", "FINALIZE", "CANCEL"],
          },
        },
      ],
      responses: {
        "200": { description: "Filtered audit logs" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/audit/{resourceType}/{resourceId}": {
    get: {
      summary: "Get audit logs for a specific resource",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "resourceType",
          in: "path" as const,
          required: true,
          schema: { type: "string" as const },
        },
        {
          name: "resourceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": { description: "Resource audit logs" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
} as const;
