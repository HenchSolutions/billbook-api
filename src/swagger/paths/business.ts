import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsBusiness = {
  "/api/business/profile": {
    get: {
      summary: "Get business profile",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Business profile",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessProfile"),
            },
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
        "200": {
          description: "Profile updated",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessProfile"),
            },
          },
        },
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
        "Invoice/receipt/outbound prefixes & sequence baselines, optional default due days, FY month for numbering, and selectable published platform invoice templates (with preview URLs). Any authenticated business member.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Effective settings (merged with defaults / business profile)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessSettings"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      summary: "Update business document settings (partial)",
      description:
        "OWNER only. Send at least one field. Use `null` to clear an override (prefix → default INV/REC/PAY; sequence → 1; defaultDueDays → off; financialYearStartMonth → use business profile; invoiceTemplateVersionId → platform default).",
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
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessSettings"),
            },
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
      description: "OWNER only — team directory (emails and roles).",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "List of business users",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessUsersListData"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      summary: "Add staff member",
      description:
        "OWNER only. Creates STAFF membership: new user (password required), links an existing BillBook user to this org (password omitted — they keep their password), or reactivates inactive STAFF (password required). Staff sign in with the same organization code + email + password and complete OTP login. On success, an email is sent to the staff address with organization code and login instructions (includes the new password when applicable).",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateStaffRequest" } },
        },
      },
      responses: {
        "201": {
          description: "Staff member created or linked",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessUser"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "409": { description: "User is already an owner or member of this business" },
      },
    },
  },
  "/api/business/users/{businessUserId}": {
    patch: {
      summary: "Update staff membership (activate / deactivate)",
      description:
        "OWNER only. Sets `isActive` on a STAFF row. Deactivating clears the user's refresh token (they are signed out everywhere). Cannot modify OWNER memberships.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "businessUserId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateStaffMembershipRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Updated membership",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessUser"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/business/dashboard": {
    get: {
      summary: "Get business dashboard metrics",
      description:
        "Business dashboard snapshot. Optional `filter` param controls the scope of period KPIs (`monthSales`, `monthProfit`, `summaryPurchase`, `grossMarginPercent`):\n- `filter=monthly` (default) — current calendar month\n- `filter=overall` — all-time totals\n\n`todaySales`, receivables/payables snapshots, charts, and stock pulse are always returned as-is.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "filter",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, enum: ["monthly", "overall"] as const },
          description:
            "`monthly` = current calendar month KPIs (default); `overall` = all-time KPIs.",
        },
      ],
      responses: {
        "200": {
          description:
            "Standard success envelope; `data` matches DashboardMetrics (numbers are JSON numbers, dates ISO 8601).",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/DashboardMetrics"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/permissions/catalog": {
    get: {
      summary: "Page permission catalog (keys + UI tree)",
      description:
        "Requires `business.role_groups.view` or `business.role_groups.manage`. Returns all valid `page.*` keys and a nested catalog for role-group checkboxes (aligned with frontend routes).",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Flat keys and nested catalog",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PermissionCatalogResponse"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/role-groups": {
    get: {
      summary: "List role groups",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Role groups with permission keys",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/RoleGroupsListData"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
    post: {
      summary: "Create role group",
      description: "Requires `business.role_groups.manage`.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateRoleGroupRequest" } },
        },
      },
      responses: {
        "201": {
          description: "Created",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/RoleGroup"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/role-groups/{roleGroupId}": {
    get: {
      summary: "Get role group by id",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "roleGroupId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/RoleGroup"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      summary: "Update role group",
      description: "Requires `business.role_groups.manage`.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "roleGroupId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateRoleGroupRequest" } },
        },
      },
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/RoleGroup"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
    delete: {
      summary: "Delete role group",
      description: "Only if no members use this group.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "roleGroupId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": { description: "Deleted" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { $ref: "#/components/responses/NotFound" },
        "409": { description: "Group still assigned to users" },
      },
    },
  },
} as const;
