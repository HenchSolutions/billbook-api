import { config } from "./config.js";
import {
  BUSINESS_TAX_TYPES,
  INVOICE_COMMUNICATION_ACTIONS,
  INVOICE_COMMUNICATION_CHANNELS,
  INVOICE_STATUSES,
  INVOICE_TYPES,
  ITEM_TAX_TYPES,
  ITEM_TYPES,
  PARTY_LEDGER_ENTRY_TYPES,
  PARTY_OUTSTANDING_STATUSES,
  PARTY_TYPES,
  PAYMENT_METHODS,
  PDF_ONLY_FORMAT,
  REPORT_FORMATS,
  STOCK_MOVEMENT_TYPES,
  SUBSCRIPTION_STATUSES,
  USER_ROLES,
} from "./constants/index.js";

const swaggerDefinition = {
  openapi: "3.0.3",
  info: {
    title: "BillBook API",
    version: "1.0.0",
    description: [
      "**BillBook** is a multi-tenant billing and invoicing backend for Indian businesses.",
      "",
      "**Highlights:**",
      "- **Auth:** OTP-based signup/login; JWT + refresh tokens; RBAC (OWNER / STAFF).",
      "- **Invoicing:** Draft → Final lifecycle; idempotent finalization (requires `Idempotency-Key`); party ledger; advance payments; credit notes.",
      "- **Items & stock:** Items (STOCK/SERVICE), units, categories; append-only stock ledger; OWNER-only adjustments with audit.",
      "- **Tax & reports:** GST summary, itemized tax report, export; sales, party outstanding, item-sales reports (max 12-month range).",
      "- **Alerts:** Low-stock and similar; list with optional `?unreadOnly=true`; PATCH to mark read.",
      "",
      "**Security:** All protected routes require `Authorization: Bearer <accessToken>`. Rate limits: 100 req/15min (global), 50 req/15min (auth OTP).",
    ].join("\n"),
    contact: {
      name: "BillBook Support",
    },
    license: {
      name: "Proprietary",
    },
  },
  servers: [
    {
      url: config.isDev ? `http://localhost:${config.port}` : "https://billbook-api.vercel.app",
      description: config.isDev ? "Local development" : "Production",
    },
    ...(config.isDev
      ? [
          {
            url: "https://billbook-api.vercel.app",
            description: "Production",
          },
        ]
      : [
          {
            url: `http://localhost:${config.port}`,
            description: "Local development",
          },
        ]),
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http" as const,
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Enter your JWT access token",
      },
    },
    parameters: {
      IdempotencyKey: {
        name: "Idempotency-Key",
        in: "header" as const,
        required: false,
        schema: { type: "string" as const, format: "uuid" },
        description:
          "Optional idempotency key for write operations. Prevents duplicate processing. 24-hour TTL. Scoped per business.",
      },
      IdempotencyKeyRequired: {
        name: "Idempotency-Key",
        in: "header" as const,
        required: true,
        schema: { type: "string" as const, format: "uuid" },
        description:
          "Required idempotency key. Prevents duplicate processing on retries. 24-hour TTL. Returns 400 if missing.",
      },
    },
    schemas: {
      ApiResponse: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const },
          data: { type: "object" as const, nullable: true },
          message: { type: "string" as const },
          error: { type: "string" as const },
          details: { type: "object" as const, nullable: true },
        },
      },
      RequestSignupOtpRequest: {
        type: "object" as const,
        required: ["email", "password", "businessName"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          password: {
            type: "string" as const,
            minLength: 8,
            example: "SecurePass1",
            description: "Min 8 chars, must include uppercase, lowercase, and digit",
          },
          firstName: { type: "string" as const, example: "John" },
          lastName: { type: "string" as const, example: "Doe" },
          businessName: { type: "string" as const, example: "Acme Corp" },
        },
      },
      VerifySignupOtpRequest: {
        type: "object" as const,
        required: ["email", "otp", "password", "businessName"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          otp: { type: "string" as const, pattern: "^\\d{6}$", example: "123456" },
          password: {
            type: "string" as const,
            minLength: 8,
            example: "SecurePass1",
            description: "Min 8 chars, must include uppercase, lowercase, and digit",
          },
          firstName: { type: "string" as const, example: "John" },
          lastName: { type: "string" as const, example: "Doe" },
          businessName: { type: "string" as const, example: "Acme Corp" },
        },
      },
      RequestLoginOtpRequest: {
        type: "object" as const,
        required: ["email", "password", "organizationCode"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          password: { type: "string" as const, example: "SecurePass123" },
          organizationCode: {
            type: "string" as const,
            minLength: 1,
            example: "ABC123",
          },
        },
      },
      VerifyLoginOtpRequest: {
        type: "object" as const,
        required: ["email", "otp", "organizationCode"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          otp: { type: "string" as const, pattern: "^\\d{6}$", example: "123456" },
          organizationCode: {
            type: "string" as const,
            minLength: 1,
            example: "ABC123",
          },
        },
      },
      RequestPasswordResetOtpRequest: {
        type: "object" as const,
        required: ["email", "organizationCode"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          organizationCode: {
            type: "string" as const,
            minLength: 1,
            example: "ABC123",
          },
        },
      },
      VerifyPasswordResetOtpRequest: {
        type: "object" as const,
        required: ["email", "organizationCode", "otp"],
        properties: {
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          organizationCode: {
            type: "string" as const,
            minLength: 1,
            example: "ABC123",
          },
          otp: { type: "string" as const, pattern: "^\\d{6}$", example: "123456" },
        },
      },
      ResetPasswordRequest: {
        type: "object" as const,
        required: ["resetToken", "newPassword"],
        properties: {
          resetToken: { type: "string" as const },
          newPassword: {
            type: "string" as const,
            minLength: 8,
            example: "SecurePass1",
            description: "Min 8 chars, must include uppercase, lowercase, and digit",
          },
        },
      },
      VerifyPasswordResetOtpResponse: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: true },
          resetToken: { type: "string" as const },
          expiresIn: {
            type: "integer" as const,
            example: 600000,
            description: "Reset token expiry in milliseconds",
          },
        },
      },
      ResetPasswordResponse: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: true },
        },
      },
      OtpRequestResponse: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: true },
          message: { type: "string" as const, example: "OTP sent to email" },
          email: { type: "string" as const, format: "email", example: "user@example.com" },
          expiresIn: {
            type: "integer" as const,
            example: 600000,
            description: "OTP expiry in milliseconds",
          },
        },
      },
      VerifyOtpAuthResponse: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: true },
          message: { type: "string" as const, example: "Login successful" },
          user: {
            type: "object" as const,
            properties: {
              id: { type: "integer" as const },
              email: { type: "string" as const },
              firstName: { type: "string" as const, nullable: true },
              lastName: { type: "string" as const, nullable: true },
            },
          },
          business: {
            type: "object" as const,
            properties: {
              id: { type: "integer" as const },
              name: { type: "string" as const },
              organizationCode: { type: "string" as const, example: "ABC123" },
            },
          },
          tokens: { $ref: "#/components/schemas/TokenPair" },
        },
      },
      RefreshTokenRequest: {
        type: "object" as const,
        required: ["refreshToken"],
        properties: {
          refreshToken: { type: "string" as const },
        },
      },
      TokenPair: {
        type: "object" as const,
        properties: {
          accessToken: { type: "string" as const },
          refreshToken: { type: "string" as const },
          expiresIn: { type: "string" as const, example: "30m" },
        },
      },
      CurrentUser: {
        type: "object" as const,
        properties: {
          user: {
            type: "object" as const,
            properties: {
              id: { type: "integer" as const },
              email: { type: "string" as const },
              firstName: { type: "string" as const, nullable: true },
              lastName: { type: "string" as const, nullable: true },
              role: { type: "string" as const, enum: USER_ROLES },
            },
          },
          business: {
            type: "object" as const,
            properties: {
              id: { type: "integer" as const },
              name: { type: "string" as const },
              organizationCode: { type: "string" as const, example: "ABC123" },
              signatureUrl: { type: "string" as const, nullable: true },
              logoUrl: { type: "string" as const, nullable: true },
              email: { type: "string" as const, nullable: true },
            },
          },
        },
      },
      BusinessProfile: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          name: { type: "string" as const },
          country: { type: "string" as const, nullable: true, example: "India" },
          phone: { type: "string" as const, nullable: true, example: "+919876543210" },
          businessType: { type: "string" as const, nullable: true, example: "Retail" },
          industryType: { type: "string" as const, nullable: true, example: "E-commerce" },
          registrationType: { type: "string" as const, nullable: true, example: "Private Limited" },
          street: { type: "string" as const, nullable: true, example: "123 Main Street" },
          area: { type: "string" as const, nullable: true, example: "Koramangala" },
          city: { type: "string" as const, nullable: true, example: "Bangalore" },
          state: { type: "string" as const, nullable: true, example: "Karnataka" },
          pincode: { type: "string" as const, nullable: true, example: "560034" },
          gstin: {
            type: "string" as const,
            nullable: true,
            pattern: "^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$",
            example: "29ABCDE1234F1Z5",
          },
          pan: {
            type: "string" as const,
            nullable: true,
            pattern: "^[A-Z]{5}[0-9]{4}[A-Z]{1}$",
            example: "ABCDE1234F",
          },
          financialYearStart: {
            type: "integer" as const,
            minimum: 1,
            maximum: 12,
            example: 4,
          },
          extraDetails: {
            type: "array" as const,
            nullable: true,
            items: {
              type: "object" as const,
              properties: {
                key: { type: "string" as const, example: "TAN" },
                value: { type: "string" as const, example: "ABCD12345E" },
              },
            },
          },
          signatureUrl: { type: "string" as const, nullable: true, format: "uri" },
          logoUrl: { type: "string" as const, nullable: true, format: "uri" },
          email: { type: "string" as const, nullable: true, format: "email" },
          taxType: { type: "string" as const, enum: BUSINESS_TAX_TYPES },
          isActive: { type: "boolean" as const },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      UpdateBusinessProfile: {
        type: "object" as const,
        required: ["name"],
        properties: {
          name: { type: "string" as const, example: "Acme Corp" },
          country: { type: "string" as const, example: "India" },
          phone: { type: "string" as const, nullable: true, example: "+919876543210" },
          businessType: { type: "string" as const, nullable: true, example: "Retail" },
          industryType: { type: "string" as const, nullable: true, example: "E-commerce" },
          registrationType: {
            type: "string" as const,
            nullable: true,
            example: "Private Limited",
          },
          street: { type: "string" as const, nullable: true, example: "123 Main Street" },
          area: { type: "string" as const, nullable: true, example: "Koramangala" },
          city: { type: "string" as const, nullable: true, example: "Bangalore" },
          state: { type: "string" as const, nullable: true, example: "Karnataka" },
          pincode: { type: "string" as const, nullable: true, example: "560034" },
          gstin: { type: "string" as const, nullable: true, example: "29ABCDE1234F1Z5" },
          pan: { type: "string" as const, nullable: true, example: "ABCDE1234F" },
          financialYearStart: { type: "integer" as const, minimum: 1, maximum: 12, default: 4 },
          extraDetails: {
            type: "array" as const,
            nullable: true,
            items: {
              type: "object" as const,
              properties: {
                key: { type: "string" as const, example: "TAN" },
                value: { type: "string" as const, example: "ABCD12345E" },
              },
              required: ["key", "value"],
            },
          },
          signatureUrl: { type: "string" as const, nullable: true, format: "uri" },
          logoUrl: { type: "string" as const, nullable: true, format: "uri" },
          email: { type: "string" as const, format: "email", nullable: true },
          taxType: { type: "string" as const, enum: BUSINESS_TAX_TYPES, default: "GST" },
        },
      },
      DashboardMetrics: {
        type: "object" as const,
        properties: {
          business: {
            type: "object" as const,
            properties: {
              id: { type: "integer" as const },
              name: { type: "string" as const },
              gstin: { type: "string" as const, nullable: true },
              taxType: { type: "string" as const },
            },
          },
          totalInvoices: { type: "integer" as const, example: 150 },
          totalRevenue: {
            type: "number" as const,
            example: 250000.5,
            description: "FINAL invoice revenue reduced by FINAL credit notes",
          },
          totalInvoicedGross: {
            type: "number" as const,
            example: 270000.5,
            description: "Gross FINAL invoice revenue (before credit notes)",
          },
          totalCredited: {
            type: "number" as const,
            example: 20000.0,
            description: "Total FINAL credit notes amount",
          },
          totalRevenueNet: {
            type: "number" as const,
            example: 250000.5,
            description: "Net revenue (totalInvoicedGross - totalCredited). Alias of totalRevenue.",
          },
          totalPaid: {
            type: "number" as const,
            example: 200000.0,
            description: "Ledger-derived PAYMENT credits linked to invoices",
          },
          totalPaidFromLedger: {
            type: "number" as const,
            example: 200000.0,
            description: "Alias of totalPaid (ledger-derived payments linked to invoices)",
          },
          totalPaidFromInvoiceField: {
            type: "number" as const,
            example: 210000.0,
            description:
              "Sum of invoices.paid_amount for FINAL invoices (may differ from ledger-derived totals if legacy data was updated without creating payments)",
          },
          totalOutstanding: {
            type: "number" as const,
            example: 50000.5,
            description:
              "Ledger-driven net outstanding (receivables - advances). Kept for backward compatibility.",
          },
          totalReceivables: {
            type: "number" as const,
            example: 80000.0,
            description: "Sum of positive party balances",
          },
          totalAdvanceBalance: {
            type: "number" as const,
            example: 30000.0,
            description: "Sum of absolute value of negative party balances",
          },
          netOutstanding: {
            type: "number" as const,
            example: 50000.0,
            description: "Receivables - advances (equivalently sum of all party balances)",
          },
          totalItems: { type: "integer" as const, example: 45 },
          totalParties: { type: "integer" as const, example: 30 },
          revenueByMonth: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                month: { type: "string" as const, example: "2026-01" },
                revenue: { type: "number" as const, example: 25000.0 },
                invoiceCount: { type: "integer" as const, example: 15 },
              },
            },
          },
          topItems: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                itemId: { type: "integer" as const },
                itemName: { type: "string" as const, example: "Widget Pro" },
                totalRevenue: { type: "number" as const, example: 50000.0 },
                totalQuantity: { type: "number" as const, example: 120 },
              },
            },
          },
          topCustomers: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                partyId: { type: "integer" as const },
                partyName: { type: "string" as const, example: "ABC Industries" },
                totalRevenue: { type: "number" as const, example: 75000.0 },
                invoiceCount: { type: "integer" as const, example: 25 },
              },
            },
          },
          invoiceStatusBreakdown: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                status: { type: "string" as const, example: "FINAL" },
                count: { type: "integer" as const, example: 120 },
                totalAmount: { type: "number" as const, example: 180000.0 },
              },
            },
          },
          paymentStatusBreakdown: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                status: {
                  type: "string" as const,
                  enum: PARTY_OUTSTANDING_STATUSES,
                  example: "PAID",
                },
                count: { type: "integer" as const, example: 80 },
                totalAmount: { type: "number" as const, example: 120000.0 },
                totalPaid: { type: "number" as const, example: 120000.0 },
              },
            },
            description:
              "Computed from invoices.paid_amount vs invoices.total_amount for FINAL invoices (invoice-field based, not ledger-derived)",
          },
          recentInvoices: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                id: { type: "integer" as const },
                invoiceNumber: { type: "string" as const, example: "INV-2026-001" },
                invoiceDate: { type: "string" as const, format: "date-time" },
                partyName: { type: "string" as const, example: "XYZ Corp" },
                totalAmount: { type: "number" as const, example: 5000.0 },
                paidAmount: { type: "number" as const, example: 2500.0 },
                status: { type: "string" as const, example: "FINAL" },
              },
            },
          },
        },
      },
      CreateItem: {
        type: "object" as const,
        required: ["name", "type"],
        description:
          "Item master. All price and tax rate fields must be strings (money-as-string rule). STOCK = inventory tracked via stock entries; SERVICE = no stock. Optional fields may be omitted or sent as null.",
        properties: {
          name: { type: "string" as const, example: "Widget" },
          type: { type: "string" as const, enum: ITEM_TYPES },
          hsnCode: { type: "string" as const, maxLength: 8, nullable: true },
          sacCode: { type: "string" as const, maxLength: 6, nullable: true },
          categoryId: {
            type: "integer" as const,
            nullable: true,
            description: "Category ID (from GET /items/categories). Null to unset.",
          },
          unit: {
            type: "string" as const,
            default: "nos",
            description:
              "Measuring unit for quantity. Use GET /items/units for options (STOCK: nos, kg, litre, etc.; SERVICE: hr, day, project, task). Stock and invoice quantities are in this unit.",
          },
          description: { type: "string" as const, nullable: true },
          isTaxable: { type: "boolean" as const, default: true },
          taxType: { type: "string" as const, enum: ITEM_TAX_TYPES, default: "GST" },
          otherTaxName: { type: "string" as const, maxLength: 100, nullable: true },
          otherTaxRate: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            default: "0",
            description: "When taxType is OTHER.",
          },
          cgstRate: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "9",
            description: "CGST rate as string (0-100). Numeric values are rejected.",
          },
          sgstRate: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "9",
            description: "SGST rate as string (0-100). Numeric values are rejected.",
          },
          igstRate: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "18",
            description: "IGST rate as string (0-100). Numeric values are rejected.",
          },
          minStockThreshold: {
            type: "string" as const,
            nullable: true,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            description:
              "Minimum quantity before a LOW_STOCK alert is created. Null = no alert. STOCK items only.",
          },
          isActive: {
            type: "boolean" as const,
            description:
              "PUT only. Active = appears in stock/invoices; inactive = item list only. Omit to leave unchanged.",
          },
        },
      },
      Item: {
        type: "object" as const,
        description: "Item master: STOCK = inventory tracked, SERVICE = no stock. No price fields.",
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          itemCode: {
            type: "string" as const,
            description: "Unique per business (e.g. ITM-00001). Generated on create.",
            example: "ITM-00001",
          },
          name: { type: "string" as const },
          type: { type: "string" as const, enum: ITEM_TYPES },
          hsnCode: { type: "string" as const, nullable: true },
          sacCode: { type: "string" as const, nullable: true },
          categoryId: { type: "integer" as const, nullable: true },
          categoryName: { type: "string" as const, nullable: true },
          unit: {
            type: "string" as const,
            example: "nos",
            description:
              "Measuring unit: kg, litre, nos, pcs, etc. All quantities for this item use this unit.",
          },
          description: { type: "string" as const, nullable: true },
          isTaxable: { type: "boolean" as const, default: true },
          taxType: { type: "string" as const, enum: ITEM_TAX_TYPES, default: "GST" },
          cgstRate: { type: "string" as const, nullable: true },
          sgstRate: { type: "string" as const, nullable: true },
          igstRate: { type: "string" as const, nullable: true },
          otherTaxName: { type: "string" as const, nullable: true },
          otherTaxRate: { type: "string" as const, nullable: true },
          minStockThreshold: {
            type: "string" as const,
            nullable: true,
            description: "Minimum quantity before a low-stock alert is created.",
          },
          isActive: {
            type: "boolean" as const,
            description:
              "Active items appear in stock, invoices, dropdowns. Inactive only in item list. Set via PUT.",
          },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      Alert: {
        type: "object" as const,
        description:
          "Business-wise alert (e.g. low stock). One unread LOW_STOCK per item when stock drops below threshold.",
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const },
          itemId: { type: "integer" as const, nullable: true },
          type: { type: "string" as const, example: "LOW_STOCK" },
          message: { type: "string" as const },
          isRead: { type: "boolean" as const, example: false },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      Category: {
        type: "object" as const,
        description: "Item category (e.g. Electronics, Grocery). Unique per business by name.",
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const },
          name: { type: "string" as const, example: "Electronics" },
        },
      },
      Unit: {
        type: "object" as const,
        description:
          "Unit option for item quantity (create/edit item dropdown). STOCK: nos, kg, litre, etc.; SERVICE: hr, day, project, task.",
        properties: {
          id: { type: "integer" as const },
          value: { type: "string" as const, example: "nos" },
          label: { type: "string" as const, example: "Numbers (nos)" },
          type: { type: "string" as const, enum: ITEM_TYPES },
        },
      },
      CreateUnit: {
        type: "object" as const,
        required: ["value", "label", "type"],
        description:
          "Custom unit for this business (OWNER only). Value must be unique (no duplicate of predefined or existing custom).",
        properties: {
          value: { type: "string" as const, example: "crate", maxLength: 50 },
          label: { type: "string" as const, example: "Crate", maxLength: 100 },
          type: { type: "string" as const, enum: ITEM_TYPES },
        },
      },
      UpdateUnit: {
        type: "object" as const,
        description:
          "Partial update for a custom unit (OWNER only). Predefined units cannot be updated.",
        properties: {
          value: { type: "string" as const, maxLength: 50 },
          label: { type: "string" as const, maxLength: 100 },
          type: { type: "string" as const, enum: ITEM_TYPES },
        },
      },
      CreateCategory: {
        type: "object" as const,
        required: ["name"],
        properties: {
          name: { type: "string" as const, example: "Electronics", maxLength: 100 },
        },
      },
      StockEntry: {
        type: "object" as const,
        description:
          "STOCK = purchase/batch (quantity immutable; use adjust-stock for corrections). SERVICE = rate entry (quantity + sellingPrice define rate; no inventory). For SERVICE, quantityPurchased/quantityAdjusted/quantitySold/actualQuantity are null.",
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const },
          itemId: { type: "integer" as const },
          item: { $ref: "#/components/schemas/Item" },
          itemName: { type: "string" as const, description: "Item name (list responses)." },
          hsnCode: { type: "string" as const, nullable: true },
          sacCode: { type: "string" as const, nullable: true },
          isTaxable: { type: "boolean" as const },
          taxType: { type: "string" as const, nullable: true },
          cgstRate: { type: "string" as const, nullable: true },
          sgstRate: { type: "string" as const, nullable: true },
          igstRate: { type: "string" as const, nullable: true },
          otherTaxName: { type: "string" as const, nullable: true },
          otherTaxRate: { type: "string" as const, nullable: true },
          itemType: {
            type: "string" as const,
            enum: ITEM_TYPES,
            description: "STOCK = batch; SERVICE = rate entry (list responses).",
          },
          categoryId: { type: "integer" as const, nullable: true },
          categoryName: { type: "string" as const, nullable: true },
          supplierName: { type: "string" as const, nullable: true },
          supplierIsActive: { type: "boolean" as const, nullable: true },
          purchaseDate: { type: "string" as const, format: "date", example: "2025-02-28" },
          quantity: { type: "string" as const },
          quantityPurchased: {
            type: "string" as const,
            nullable: true,
            description: "Same as quantity for STOCK batch. Null for SERVICE.",
          },
          quantityAdjusted: {
            type: "string" as const,
            nullable: true,
            description: "Net adjustment for STOCK batch. Null for SERVICE.",
          },
          quantitySold: {
            type: "string" as const,
            nullable: true,
            description: "Sold from batch (STOCK). Null for SERVICE.",
          },
          actualQuantity: {
            type: "string" as const,
            nullable: true,
            description:
              "quantityPurchased + quantityAdjusted - quantitySold (STOCK). Null for SERVICE.",
          },
          sellingPrice: { type: "string" as const, nullable: true },
          purchasePrice: { type: "string" as const, nullable: true },
          supplierId: { type: "integer" as const, nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      StockListItem: {
        type: "object" as const,
        properties: {
          item: { $ref: "#/components/schemas/Item" },
          itemId: { type: "integer" as const },
          itemName: { type: "string" as const },
          hsnCode: { type: "string" as const, nullable: true },
          sacCode: { type: "string" as const, nullable: true },
          isTaxable: { type: "boolean" as const },
          taxType: { type: "string" as const, nullable: true },
          cgstRate: { type: "string" as const, nullable: true },
          sgstRate: { type: "string" as const, nullable: true },
          igstRate: { type: "string" as const, nullable: true },
          otherTaxName: { type: "string" as const, nullable: true },
          otherTaxRate: { type: "string" as const, nullable: true },
          itemType: { type: "string" as const, enum: ITEM_TYPES },
          unit: { type: "string" as const },
          categoryId: { type: "integer" as const, nullable: true },
          categoryName: { type: "string" as const, nullable: true },
          minStockThreshold: { type: "string" as const, nullable: true },
          quantityPurchased: { type: "string" as const, nullable: true },
          quantityAdjusted: { type: "string" as const, nullable: true },
          quantitySold: { type: "string" as const, nullable: true },
          actualQuantity: { type: "string" as const, nullable: true },
          stockValue: { type: "string" as const, nullable: true },
          purchasedValue: { type: "string" as const, nullable: true },
          isLowStock: { type: "boolean" as const, nullable: true },
          stockEntriesCount: { type: "integer" as const },
          defaultRate: { type: "string" as const, nullable: true },
          supplierId: { type: "integer" as const, nullable: true },
          supplierName: { type: "string" as const, nullable: true },
          supplierIsActive: { type: "boolean" as const, nullable: true },
        },
      },
      StockListResponse: {
        type: "object" as const,
        properties: {
          stock: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/StockListItem" },
          },
          count: { type: "integer" as const },
          total: { type: "integer" as const },
          summary: {
            type: "object" as const,
            properties: {
              stockValue: {
                type: "object" as const,
                properties: {
                  totalItems: { type: "integer" as const },
                  totalQuantity: { type: "string" as const },
                  totalAmount: { type: "string" as const },
                  totalPurchasedValue: { type: "string" as const },
                },
              },
              lowStock: {
                type: "object" as const,
                properties: {
                  totalItems: { type: "integer" as const },
                  totalQuantity: { type: "string" as const },
                },
              },
            },
          },
        },
      },
      StockEntriesListResponse: {
        type: "object" as const,
        properties: {
          entries: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/StockEntry" },
          },
          count: { type: "integer" as const },
          total: { type: "integer" as const },
        },
      },
      CreateStockEntry: {
        type: "object" as const,
        required: ["itemId"],
        properties: {
          itemId: { type: "integer" as const },
          purchaseDate: {
            type: "string" as const,
            format: "date",
            example: "2025-02-28",
            description: "Optional. Omitted for SERVICE items; defaults to today.",
          },
          quantity: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            description:
              'Required for STOCK items. For SERVICE items, quantity is always 1 (omit or pass "1").',
          },
          sellingPrice: { type: "string" as const, nullable: true },
          purchasePrice: { type: "string" as const, nullable: true },
          supplierId: { type: "integer" as const, nullable: true },
        },
      },
      UpdateStockEntry: {
        type: "object" as const,
        description:
          "Update editable stock entry details. Quantity is immutable after creation; use adjust-stock for quantity corrections.",
        properties: {
          purchaseDate: { type: "string" as const, format: "date", example: "2025-02-28" },
          sellingPrice: { type: "string" as const, nullable: true },
          purchasePrice: { type: "string" as const, nullable: true },
          supplierId: { type: "integer" as const, nullable: true },
        },
      },
      ItemDetail: {
        type: "object" as const,
        description: "Item with current stock information",
        allOf: [
          { $ref: "#/components/schemas/Item" },
          {
            type: "object" as const,
            properties: {
              currentStock: { type: "number" as const, example: 42 },
            },
          },
        ],
      },
      StockAdjustment: {
        type: "object" as const,
        required: ["quantity", "reason"],
        description:
          "OWNER-only operation. Item ID comes from path (/items/:itemId/adjust-stock). Quantity bounded to ±10,000 per adjustment. Reason is mandatory. Optional stockEntryId attributes the adjustment to a specific batch (for audit/ledger); quantity is still deducted at item level.",
        properties: {
          quantity: {
            type: "string" as const,
            pattern: "^-?\\d+(\\.\\d{1,2})?$",
            example: "10.00",
            description:
              "Signed quantity string. Positive = add stock, negative = deduct. Bounded to ±10,000.",
          },
          reason: {
            type: "string" as const,
            minLength: 1,
            example: "Inventory correction - stock count mismatch",
            description: "Required. Stored in audit log for forensic review.",
          },
          stockEntryId: {
            type: "integer" as const,
            description:
              "Optional. When provided, this adjustment is attributed to the given stock entry (batch) for ledger and audit. Must belong to this item. Use batch id from GET /items/stock-entries or GET /items/:itemId/stock-entries.",
          },
        },
      },
      CreateParty: {
        type: "object" as const,
        required: ["name"],
        properties: {
          name: { type: "string" as const, example: "ABC Enterprises" },
          type: { type: "string" as const, enum: PARTY_TYPES, default: "CUSTOMER" },
          gstin: { type: "string" as const, nullable: true },
          email: { type: "string" as const, format: "email" },
          phone: { type: "string" as const },
          address: { type: "string" as const },
          city: { type: "string" as const },
          state: { type: "string" as const },
          postalCode: { type: "string" as const },
          openingBalance: {
            type: "string" as const,
            default: "0",
            pattern: "^\\d+(\\.\\d{1,2})?$",
          },
          contactPersonName: {
            type: "string" as const,
            nullable: true,
            description: "Contact person name for this party.",
          },
          contactPersonMobile: {
            type: "string" as const,
            nullable: true,
            description: "Contact person mobile number.",
          },
          isActive: {
            type: "boolean" as const,
            description: "PUT only. false = inactive, true = active.",
          },
        },
      },
      Party: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          partyCode: {
            type: "string" as const,
            description: "Unique per business (e.g. P-00001). Generated on create.",
            example: "P-00001",
          },
          name: { type: "string" as const },
          type: { type: "string" as const, enum: PARTY_TYPES },
          gstin: { type: "string" as const, nullable: true },
          email: { type: "string" as const, nullable: true },
          phone: { type: "string" as const, nullable: true },
          address: { type: "string" as const, nullable: true },
          city: { type: "string" as const, nullable: true },
          state: { type: "string" as const, nullable: true },
          postalCode: { type: "string" as const, nullable: true },
          openingBalance: { type: "string" as const, nullable: true },
          contactPersonName: { type: "string" as const, nullable: true },
          contactPersonMobile: { type: "string" as const, nullable: true },
          isActive: {
            type: "boolean" as const,
            description: "Active parties are visible in default party lists.",
          },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      PartyLedgerEntry: {
        type: "object" as const,
        description: "Append-only accounting ledger entry for a party.",
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const },
          partyId: { type: "integer" as const },
          entryType: {
            type: "string" as const,
            enum: PARTY_LEDGER_ENTRY_TYPES,
          },
          referenceType: { type: "string" as const, nullable: true, example: "INVOICE" },
          referenceId: { type: "integer" as const, nullable: true, example: 123 },
          debitAmount: { type: "string" as const, nullable: true, example: "5000.00" },
          creditAmount: { type: "string" as const, nullable: true, example: "5000.00" },
          runningBalance: { type: "string" as const, example: "10000.00" },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      PartyLedger: {
        type: "object" as const,
        properties: {
          partyId: { type: "integer" as const },
          openingBalance: { type: "string" as const, example: "0.00" },
          currentBalance: { type: "string" as const, example: "12000.00" },
          totalDebits: { type: "string" as const, example: "15000.00" },
          totalCredits: { type: "string" as const, example: "3000.00" },
          entries: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/PartyLedgerEntry" },
          },
        },
      },
      PartyBalance: {
        type: "object" as const,
        properties: {
          partyId: { type: "integer" as const },
          currentBalance: { type: "string" as const, example: "12000.00" },
          receivable: { type: "string" as const, example: "12000.00" },
          advance: { type: "string" as const, example: "0.00" },
        },
      },
      PartyStatementTotals: {
        type: "object" as const,
        properties: {
          debit: { type: "string" as const, example: "5000.00" },
          credit: { type: "string" as const, example: "2500.00" },
        },
      },
      PartyStatementPeriod: {
        type: "object" as const,
        properties: {
          startDate: { type: "string" as const, format: "date-time" },
          endDate: { type: "string" as const, format: "date-time" },
          days: { type: "integer" as const, example: 30 },
        },
      },
      PartyStatement: {
        type: "object" as const,
        properties: {
          partyId: { type: "integer" as const },
          openingBalance: { type: "string" as const, example: "0.00" },
          closingBalance: { type: "string" as const, example: "2500.00" },
          totals: { $ref: "#/components/schemas/PartyStatementTotals" },
          entries: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/PartyLedgerEntry" },
          },
          period: { $ref: "#/components/schemas/PartyStatementPeriod" },
        },
      },
      PartyStatementPdf: {
        type: "object" as const,
        description:
          "PDF response is metadata-only. PDF bytes are uploaded to storage when configured.",
        properties: {
          partyId: { type: "integer" as const },
          downloadUrl: { type: "string" as const, nullable: true },
          format: { type: "string" as const, enum: PDF_ONLY_FORMAT, example: "pdf" },
          storageConfigured: { type: "boolean" as const },
          generatedAt: { type: "string" as const, format: "date-time", nullable: true },
          period: { $ref: "#/components/schemas/PartyStatementPeriod" },
          openingBalance: { type: "string" as const },
          closingBalance: { type: "string" as const },
          totals: { $ref: "#/components/schemas/PartyStatementTotals" },
        },
      },
      AdvancePayment: {
        type: "object" as const,
        description: "Advance/on-account payment (no invoice linkage).",
        properties: {
          id: { type: "integer" as const },
          partyId: { type: "integer" as const },
          invoiceId: { type: "integer" as const, nullable: true },
          amount: { type: "string" as const, example: "500.00" },
          paymentMethod: {
            type: "string" as const,
            enum: PAYMENT_METHODS,
          },
          referenceNumber: { type: "string" as const, nullable: true },
          notes: { type: "string" as const, nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      MarkInvoiceCommunication: {
        type: "object" as const,
        properties: {
          channel: {
            type: "string" as const,
            enum: INVOICE_COMMUNICATION_CHANNELS,
            default: "MANUAL",
          },
          metadata: {
            description: "Arbitrary metadata for client-side tracking.",
            type: "object" as const,
            additionalProperties: true,
            nullable: true,
          },
        },
      },
      InvoiceCommunication: {
        type: "object" as const,
        description: "Idempotent per day per invoice + action.",
        properties: {
          id: { type: "integer" as const },
          business_id: { type: "integer" as const },
          invoice_id: { type: "integer" as const },
          action: { type: "string" as const, enum: INVOICE_COMMUNICATION_ACTIONS },
          channel: { type: "string" as const, enum: INVOICE_COMMUNICATION_CHANNELS },
          metadata: { type: "object" as const, additionalProperties: true, nullable: true },
          action_date: { type: "string" as const, format: "date" },
          created_at: { type: "string" as const, format: "date-time" },
        },
      },
      InvoiceItemInput: {
        type: "object" as const,
        required: ["stockEntryId", "quantity"],
        properties: {
          stockEntryId: { type: "integer" as const, example: 101 },
          quantity: { type: "string" as const, pattern: "^\\d+(\\.\\d{1,2})?$", example: "5.00" },
          unitPrice: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "999.99",
            description: "Optional. If omitted, server uses stock entry selling price.",
          },
          discountPercent: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "10.00",
          },
        },
      },
      CreateInvoice: {
        type: "object" as const,
        required: ["partyId", "invoiceDate", "items"],
        properties: {
          partyId: { type: "integer" as const, example: 1 },
          invoiceType: {
            type: "string" as const,
            enum: INVOICE_TYPES,
            default: "SALE_INVOICE",
          },
          invoiceDate: {
            type: "string" as const,
            format: "date",
            example: "2026-02-15",
            description: "Accepts YYYY-MM-DD or ISO datetime.",
          },
          dueDate: {
            type: "string" as const,
            format: "date",
            example: "2026-03-15",
            description: "Accepts YYYY-MM-DD or ISO datetime.",
          },
          items: {
            type: "array" as const,
            minItems: 1,
            items: { $ref: "#/components/schemas/InvoiceItemInput" },
          },
          discountAmount: { type: "string" as const, default: "0", example: "0.00" },
          discountPercent: { type: "string" as const, default: "0", example: "0.00" },
          roundOffAmount: { type: "string" as const, default: "0", example: "0.00" },
          notes: { type: "string" as const },
        },
      },
      Invoice: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          invoiceNumber: { type: "string" as const, example: "INV-000001" },
          financialYear: {
            type: "string" as const,
            nullable: true,
            example: "2025-2026",
            description: "Financial year the invoice belongs to",
          },
          invoiceType: { type: "string" as const, enum: INVOICE_TYPES },
          status: { type: "string" as const, enum: INVOICE_STATUSES },
          partyId: { type: "integer" as const },
          partyName: { type: "string" as const, nullable: true },
          partyType: { type: "string" as const, nullable: true },
          partyPhone: { type: "string" as const, nullable: true },
          partyGstin: { type: "string" as const, nullable: true },
          invoiceDate: { type: "string" as const, format: "date-time" },
          dueDate: { type: "string" as const, format: "date-time", nullable: true },
          subTotal: { type: "string" as const },
          discountAmount: { type: "string" as const, nullable: true },
          discountPercent: { type: "string" as const, nullable: true },
          roundOffAmount: { type: "string" as const, nullable: true },
          cgstAmount: { type: "string" as const, nullable: true },
          sgstAmount: { type: "string" as const, nullable: true },
          igstAmount: { type: "string" as const, nullable: true },
          totalTax: { type: "string" as const, nullable: true },
          totalAmount: { type: "string" as const },
          paidAmount: { type: "string" as const, nullable: true },
          notes: { type: "string" as const, nullable: true },
          storagePath: { type: "string" as const, nullable: true },
          finalizedAt: { type: "string" as const, format: "date-time", nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
          deletedAt: { type: "string" as const, format: "date-time", nullable: true },

          // Accounting-derived fields (computed)
          isOverdue: {
            type: "boolean" as const,
            example: true,
            description: "FINAL invoice with dueDate < today and non-zero dueAmount",
          },
          overdueDays: { type: "integer" as const, example: 12 },
          dueAmount: {
            type: "string" as const,
            example: "2500.00",
            description: "max(totalAmount - paidAmount, 0). Returns 0.00 for non-FINAL invoices.",
          },
        },
      },
      InvoiceItem: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          itemId: { type: "integer" as const },
          stockEntryId: { type: "integer" as const, nullable: true },
          itemName: { type: "string" as const, nullable: true },
          hsnCode: { type: "string" as const, nullable: true },
          sacCode: { type: "string" as const, nullable: true },
          quantity: { type: "string" as const },
          unitPrice: { type: "string" as const },
          discountPercent: { type: "string" as const, nullable: true },
          discountAmount: { type: "string" as const, nullable: true },
          lineTotal: { type: "string" as const },
          cgstRate: { type: "string" as const, nullable: true },
          sgstRate: { type: "string" as const, nullable: true },
          igstRate: { type: "string" as const, nullable: true },
          cgstAmount: { type: "string" as const, nullable: true },
          sgstAmount: { type: "string" as const, nullable: true },
          igstAmount: { type: "string" as const, nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      InvoiceDetail: {
        type: "object" as const,
        description: "Invoice with line items and payment history",
        allOf: [
          { $ref: "#/components/schemas/Invoice" },
          {
            type: "object" as const,
            properties: {
              items: {
                type: "array" as const,
                items: { $ref: "#/components/schemas/InvoiceItem" },
              },
              payments: {
                type: "array" as const,
                items: { $ref: "#/components/schemas/Payment" },
              },
            },
          },
        ],
      },
      RecordPayment: {
        type: "object" as const,
        required: ["amount", "paymentMethod"],
        properties: {
          amount: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "5000.00",
            description: "Non-negative decimal string; must be greater than zero.",
          },
          paymentMethod: {
            type: "string" as const,
            enum: PAYMENT_METHODS,
          },
          referenceNumber: { type: "string" as const },
          notes: { type: "string" as const },
        },
      },
      Payment: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          invoiceId: { type: "integer" as const },
          amount: { type: "string" as const },
          paymentMethod: { type: "string" as const },
          referenceNumber: { type: "string" as const, nullable: true },
          notes: { type: "string" as const, nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      SubscriptionPlan: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          name: { type: "string" as const },
          description: { type: "string" as const, nullable: true },
          price: { type: "string" as const },
          currency: { type: "string" as const },
          invoiceLimit: { type: "integer" as const },
          userLimit: { type: "integer" as const },
          storageLimitGb: { type: "integer" as const },
          isActive: { type: "boolean" as const },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      Subscription: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          planId: { type: "integer" as const },
          status: { type: "string" as const, enum: SUBSCRIPTION_STATUSES },
          startDate: { type: "string" as const, format: "date-time" },
          endDate: { type: "string" as const, format: "date-time", nullable: true },
          invoicesThisMonth: { type: "integer" as const, nullable: true },
          usersCount: { type: "integer" as const, nullable: true },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
        },
      },
      CreateSubscription: {
        type: "object" as const,
        required: ["planId"],
        properties: {
          planId: { type: "integer" as const, example: 1 },
        },
      },
      AuditLog: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          organizationCode: {
            type: "string" as const,
            nullable: true,
            description: "Denormalized org code for reporting/filtering.",
            example: "ABC123",
          },
          actorUserId: {
            type: "integer" as const,
            nullable: true,
            description: "User who performed the action",
          },
          actorName: {
            type: "string" as const,
            nullable: true,
            description: "Resolved actor display name (full name/email)",
          },
          actorRole: {
            type: "string" as const,
            nullable: true,
            enum: USER_ROLES,
            description: "Role of the actor at time of action",
          },
          action: { type: "string" as const },
          resourceType: { type: "string" as const },
          resourceId: { type: "integer" as const, nullable: true },
          resourceName: {
            type: "string" as const,
            nullable: true,
            description: "Resolved resource label (e.g., item name, invoice number)",
          },
          changes: { type: "object" as const, nullable: true },
          ipAddress: {
            type: "string" as const,
            nullable: true,
            description: "Client IP when the action was performed (from request or proxy).",
          },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      CreateCreditNote: {
        type: "object" as const,
        required: ["invoiceId", "amount"],
        properties: {
          invoiceId: { type: "integer" as const, example: 1 },
          amount: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            example: "500.00",
            description: "Must be positive and not exceed remaining invoice total",
          },
          reason: { type: "string" as const, example: "Goods returned" },
          affectsInventory: {
            type: "boolean" as const,
            default: false,
            description: "Whether to reverse inventory on finalization",
          },
        },
      },
      CreditNote: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          invoiceId: { type: "integer" as const },
          creditNoteNumber: { type: "string" as const, example: "CN-000001" },
          amount: { type: "string" as const },
          reason: { type: "string" as const, nullable: true },
          affectsInventory: {
            type: "boolean" as const,
            description: "Whether inventory was reversed",
          },
          status: { type: "string" as const, enum: [INVOICE_STATUSES[0], INVOICE_STATUSES[1]] },
          createdAt: { type: "string" as const, format: "date-time" },
          updatedAt: { type: "string" as const, format: "date-time" },
          deletedAt: { type: "string" as const, format: "date-time", nullable: true },
        },
      },
      StockMovement: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          businessId: { type: "integer" as const, description: "Owning business ID" },
          itemId: { type: "integer" as const },
          movementType: {
            type: "string" as const,
            enum: STOCK_MOVEMENT_TYPES,
          },
          quantity: { type: "string" as const },
          referenceId: { type: "integer" as const, nullable: true },
          referenceType: { type: "string" as const, nullable: true },
          notes: { type: "string" as const, nullable: true },
          createdBy: {
            type: "integer" as const,
            nullable: true,
            description: "User who created this movement",
          },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      BusinessUser: {
        type: "object" as const,
        properties: {
          id: { type: "integer" as const },
          userId: { type: "integer" as const },
          email: { type: "string" as const },
          firstName: { type: "string" as const, nullable: true },
          lastName: { type: "string" as const, nullable: true },
          role: { type: "string" as const, enum: USER_ROLES },
          isActive: { type: "boolean" as const },
          createdAt: { type: "string" as const, format: "date-time" },
        },
      },
      UpdateInvoice: {
        type: "object" as const,
        properties: {
          partyId: { type: "integer" as const },
          invoiceType: { type: "string" as const, enum: INVOICE_TYPES },
          invoiceDate: {
            type: "string" as const,
            format: "date",
            description: "Accepts YYYY-MM-DD or ISO datetime.",
          },
          dueDate: {
            type: "string" as const,
            format: "date",
            nullable: true,
            description: "Accepts YYYY-MM-DD or ISO datetime. Use null to clear due date.",
          },
          notes: { type: "string" as const },
          discountAmount: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            description: "Flat discount amount. Triggers server-side total recalculation.",
          },
          discountPercent: {
            type: "string" as const,
            pattern: "^\\d+(\\.\\d{1,2})?$",
            description: "Percentage discount. Triggers server-side total recalculation.",
          },
          roundOffAmount: {
            type: "string" as const,
            pattern: "^-?\\d+(\\.\\d{1,2})?$",
            description: "Round-off amount added to total amount.",
          },
        },
        description:
          "Only DRAFT invoices can be updated. Finalized and cancelled invoices are immutable. Changing party/discount/round-off values triggers server-side recalculation.",
      },
      Error401: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: false },
          error: { type: "string" as const, example: "Missing or invalid authorization header" },
        },
      },
      Error403: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: false },
          error: { type: "string" as const, example: "Insufficient permissions" },
          code: { type: "string" as const, example: "FORBIDDEN" },
        },
      },
      Error404: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: false },
          error: { type: "string" as const, example: "Resource not found" },
        },
      },
      ValidationError: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: false },
          error: { type: "string" as const, example: "Validation error" },
          details: {
            type: "array" as const,
            items: {
              type: "object" as const,
              properties: {
                path: { type: "string" as const },
                message: { type: "string" as const },
              },
            },
          },
        },
      },
      Error429: {
        type: "object" as const,
        properties: {
          success: { type: "boolean" as const, example: false },
          error: {
            type: "string" as const,
            example: "Too many requests, please try again later",
          },
        },
      },
      GSTMonthlyBreakdown: {
        type: "object" as const,
        properties: {
          month: { type: "string" as const, example: "2026-01" },
          cgst: { type: "string" as const, example: "5000.00" },
          sgst: { type: "string" as const, example: "5000.00" },
          igst: { type: "string" as const, example: "0.00" },
          totalTax: { type: "string" as const, example: "10000.00" },
          totalAmount: { type: "string" as const, example: "110000.00" },
          invoiceCount: { type: "integer" as const, example: 25 },
        },
      },
      GSTSummaryReport: {
        type: "object" as const,
        properties: {
          period: {
            type: "object" as const,
            properties: {
              startDate: { type: "string" as const, format: "date", example: "2026-01-01" },
              endDate: { type: "string" as const, format: "date", example: "2026-12-31" },
            },
          },
          monthlyBreakdown: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/GSTMonthlyBreakdown" },
          },
          totalCgst: { type: "string" as const, example: "60000.00" },
          totalSgst: { type: "string" as const, example: "60000.00" },
          totalIgst: { type: "string" as const, example: "0.00" },
        },
      },
      ItemizedTaxItem: {
        type: "object" as const,
        properties: {
          invoiceId: { type: "integer" as const },
          invoiceNumber: { type: "string" as const, example: "INV-000001" },
          invoiceDate: { type: "string" as const, format: "date-time" },
          cgstAmount: { type: "string" as const, example: "450.00" },
          sgstAmount: { type: "string" as const, example: "450.00" },
          igstAmount: { type: "string" as const, example: "0.00" },
          totalTax: { type: "string" as const, example: "900.00" },
          totalAmount: { type: "string" as const, example: "5900.00" },
        },
      },
      ItemizedTaxReport: {
        type: "object" as const,
        properties: {
          invoices: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/ItemizedTaxItem" },
          },
          count: { type: "integer" as const },
        },
      },
      SalesReportItem: {
        type: "object" as const,
        properties: {
          date: { type: "string" as const, format: "date-time" },
          invoiceNumber: { type: "string" as const, example: "INV-000001" },
          partyName: { type: "string" as const, example: "ABC Corp" },
          totalAmount: { type: "string" as const, example: "5900.00" },
          totalTax: { type: "string" as const, example: "900.00" },
          paidAmount: { type: "string" as const, example: "5900.00" },
          outstanding: { type: "string" as const, example: "0.00" },
          status: { type: "string" as const, enum: INVOICE_STATUSES },
        },
      },
      SalesReport: {
        type: "object" as const,
        properties: {
          period: {
            type: "object" as const,
            properties: {
              startDate: { type: "string" as const, format: "date", example: "2026-01-01" },
              endDate: { type: "string" as const, format: "date", example: "2026-12-31" },
            },
          },
          sales: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/SalesReportItem" },
          },
          summary: {
            type: "object" as const,
            properties: {
              totalInvoices: { type: "integer" as const },
              totalAmount: { type: "string" as const, example: "150000.00" },
              totalTax: { type: "string" as const, example: "23000.00" },
              totalPaid: { type: "string" as const, example: "120000.00" },
              totalOutstanding: { type: "string" as const, example: "30000.00" },
            },
          },
        },
      },
      PartyOutstandingItem: {
        type: "object" as const,
        properties: {
          partyId: { type: "integer" as const },
          partyName: { type: "string" as const, example: "ABC Corp" },
          type: { type: "string" as const, enum: PARTY_TYPES },
          totalInvoiced: { type: "string" as const, example: "50000.00" },
          totalPaid: { type: "string" as const, example: "30000.00" },
          outstanding: { type: "string" as const, example: "20000.00" },
        },
      },
      PartyOutstandingReport: {
        type: "object" as const,
        properties: {
          parties: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/PartyOutstandingItem" },
          },
          summary: {
            type: "object" as const,
            properties: {
              totalParties: { type: "integer" as const },
              totalInvoiced: { type: "string" as const, example: "200000.00" },
              totalPaid: { type: "string" as const, example: "150000.00" },
              totalOutstanding: { type: "string" as const, example: "50000.00" },
            },
          },
        },
      },
      ItemSalesItem: {
        type: "object" as const,
        properties: {
          itemId: { type: "integer" as const },
          itemName: { type: "string" as const, example: "Widget Pro" },
          unit: { type: "string" as const, example: "nos" },
          totalQuantity: { type: "string" as const, example: "150.00" },
          totalAmount: { type: "string" as const, example: "75000.00" },
          avgPrice: { type: "string" as const, example: "500.00" },
        },
      },
      ItemSalesReport: {
        type: "object" as const,
        properties: {
          period: {
            type: "object" as const,
            properties: {
              startDate: { type: "string" as const, format: "date", example: "2026-01-01" },
              endDate: { type: "string" as const, format: "date", example: "2026-12-31" },
            },
          },
          items: {
            type: "array" as const,
            items: { $ref: "#/components/schemas/ItemSalesItem" },
          },
          summary: {
            type: "object" as const,
            properties: {
              totalItems: { type: "integer" as const },
              totalQuantity: { type: "string" as const, example: "500.00" },
              totalAmount: { type: "string" as const, example: "250000.00" },
            },
          },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: "Authentication required",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error401" } } },
      },
      Forbidden: {
        description: "Insufficient permissions (requires OWNER role)",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error403" } } },
      },
      NotFound: {
        description: "Resource not found",
        content: { "application/json": { schema: { $ref: "#/components/schemas/Error404" } } },
      },
      ValidationError: {
        description: "Validation error",
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/ValidationError" } },
        },
      },
      TooManyRequests: {
        description: "Rate limit exceeded",
        headers: {
          "X-RateLimit-Limit": {
            schema: { type: "integer" as const },
            description: "Maximum requests allowed in the window",
          },
          "X-RateLimit-Remaining": {
            schema: { type: "integer" as const },
            description: "Remaining requests in the current window",
          },
          "X-RateLimit-Reset": {
            schema: { type: "integer" as const },
            description: "Unix timestamp when the window resets",
          },
        },
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/Error429" } },
        },
      },
    },
  },
  tags: [
    { name: "Health", description: "Service health check" },
    { name: "Alerts", description: "Business-wise alerts (e.g. low stock)" },
    { name: "Auth", description: "Authentication & authorization" },
    { name: "Business", description: "Business profile & dashboard" },
    { name: "Items", description: "Item master & inventory management" },
    { name: "Parties", description: "Customer & supplier management" },
    { name: "Invoices", description: "Invoice lifecycle management" },
    { name: "Tax", description: "GST tax reports" },
    { name: "Reports", description: "Business reports & analytics" },
    { name: "Subscriptions", description: "Subscription & plan management" },
    { name: "Credit Notes", description: "Credit note management for finalized invoices" },
    { name: "Audit", description: "Audit trail & activity logs (OWNER only)" },
  ],
  paths: {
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
          "Requests a 6-digit OTP for password reset. Response is generic to avoid user enumeration.",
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
            description: "OTP requested (generic response)",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/OtpRequestResponse" } },
            },
          },
          "400": { $ref: "#/components/responses/ValidationError" },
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
          "400": { description: "Invalid or expired OTP" },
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
            description:
              "Search by item name, description, category, HSN or SAC (case-insensitive)",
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
            description:
              "Search by item name, description, category, HSN or SAC (case-insensitive)",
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
            description:
              "Search by item name, description, category, HSN or SAC (case-insensitive)",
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
        summary: "Record an advance/on-account payment (no invoice linkage)",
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
          "Date filtering uses an inclusive YYYY-MM-DD range and requires both startDate and endDate together.",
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
          "Only DRAFT invoices can be updated. Finalized and cancelled invoices are immutable. When discountAmount or discountPercent are changed, subTotal and totalAmount are automatically recalculated server-side.",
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
          "Requires OWNER role. DRAFT invoices are cancelled directly. FINAL invoices cannot be deleted — issue a credit note instead.",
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
          "200": { description: "Invoice cancelled" },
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
        summary: "Record a payment against an invoice",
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
            description: "Payment recorded",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Payment" } } },
          },
          "400": { description: "Validation error or payment exceeds invoice total amount" },
          "404": { $ref: "#/components/responses/NotFound" },
          "409": { description: "Payments can only be recorded on FINAL invoices" },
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
  },
};

export default swaggerDefinition;
