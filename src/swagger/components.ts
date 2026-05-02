import {
  BUSINESS_TRANSACTION_KINDS,
  BUSINESS_TAX_TYPES,
  INVOICE_COMMUNICATION_ACTIONS,
  INVOICE_COMMUNICATION_CHANNELS,
  INVOICE_STATUSES,
  INVOICE_TYPES,
  ITEM_TAX_TYPES,
  ITEM_TYPES,
  OUTBOUND_PAYMENT_CATEGORIES,
  PARTY_LEDGER_ENTRY_TYPES,
  PARTY_OUTSTANDING_STATUSES,
  PARTY_TYPES,
  PAYMENT_METHODS,
  PDF_ONLY_FORMAT,
  STOCK_MOVEMENT_TYPES,
  USER_ROLES,
} from "../constants/index.js";

export const swaggerComponents = {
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
      description:
        "Generic API envelope. Successful JSON responses from `ResponseHelper` use `success` + `data` (+ optional `message`, `requestId`). Errors use `success: false` and `error` (see Error* schemas).",
      properties: {
        success: { type: "boolean" as const },
        data: { type: "object" as const, nullable: true },
        message: { type: "string" as const },
        error: { type: "string" as const },
        details: { type: "object" as const, nullable: true },
        requestId: { type: "string" as const },
      },
    },
    /** Compose with `allOf` + object `{ properties: { data: … }, required: ["data"] }` (see `successEnvelope` helper in code). */
    ApiSuccessEnvelopeBase: {
      type: "object" as const,
      properties: {
        success: { type: "boolean" as const, example: true },
        message: {
          type: "string" as const,
          description: "Human-readable message when the handler sets one",
        },
        requestId: {
          type: "string" as const,
          description: "Correlation id when request-id middleware attaches it",
        },
      },
      required: ["success"] as const,
    },
    HealthCheckData: {
      type: "object" as const,
      required: ["status", "timestamp"] as const,
      properties: {
        status: { type: "string" as const, example: "ok" },
        timestamp: { type: "string" as const, format: "date-time" },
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
    /** Forgot password request-otp — **200** only after OTP email is sent successfully. */
    PasswordResetOtpRequestResponse: {
      type: "object" as const,
      properties: {
        success: { type: "boolean" as const, example: true },
        message: {
          type: "string" as const,
          example: "A verification code has been sent to your email.",
        },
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
            role: {
              type: "string" as const,
              enum: USER_ROLES,
              description: "System role: OWNER, STAFF (team member), or ADMIN.",
            },
            roleGroupId: {
              type: "integer" as const,
              nullable: true,
              description: "Business role group id when role is STAFF; null for OWNER/ADMIN.",
            },
            roleGroupName: {
              type: "string" as const,
              nullable: true,
              description: "Display name of the role group (e.g. “Sales”, “Accountant”).",
            },
            pages: {
              type: "array" as const,
              items: { type: "string" as const, example: "page.invoices.sales" },
              description:
                "Canonical `page.*` keys. OWNER/ADMIN: full list; STAFF: role group plus implied keys (e.g. `page.role_groups_manage` → `page.role_groups`).",
            },
            permissions: {
              type: "array" as const,
              items: { type: "string" as const },
              description:
                "Canonical `page.*` keys (same array as `pages`); OWNER/ADMIN receive the full catalog.",
            },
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
            validityEnd: {
              type: "string" as const,
              format: "date-time",
              nullable: true,
              description: "Trial or access validity end; null if not set.",
            },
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
        accountHolderName: { type: "string" as const, nullable: true, maxLength: 200 },
        bankAccountNumber: {
          type: "string" as const,
          nullable: true,
          minLength: 6,
          maxLength: 34,
          pattern: "^[0-9]{6,34}$",
        },
        bankName: { type: "string" as const, nullable: true, maxLength: 200 },
        branchName: { type: "string" as const, nullable: true, maxLength: 200 },
        ifscCode: {
          type: "string" as const,
          nullable: true,
          minLength: 11,
          maxLength: 11,
          pattern: "^[A-Z0-9]{11}$",
          example: "HDFC0001234",
        },
        bankCity: { type: "string" as const, nullable: true, maxLength: 100 },
        bankState: { type: "string" as const, nullable: true, maxLength: 100 },
        transferModes: {
          type: "array" as const,
          nullable: true,
          items: { type: "string" as const, enum: ["NEFT", "RTGS", "IMPS", "UPI"] },
        },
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
        accountHolderName: { type: "string" as const, nullable: true, maxLength: 200 },
        bankAccountNumber: {
          type: "string" as const,
          nullable: true,
          minLength: 6,
          maxLength: 34,
          pattern: "^[0-9]{6,34}$",
        },
        confirmAccountNumber: {
          type: "string" as const,
          nullable: true,
          minLength: 6,
          maxLength: 34,
          pattern: "^[0-9]{6,34}$",
          description: "Used only for request validation; never stored.",
        },
        bankName: { type: "string" as const, nullable: true, maxLength: 200 },
        branchName: { type: "string" as const, nullable: true, maxLength: 200 },
        ifscCode: {
          type: "string" as const,
          nullable: true,
          minLength: 11,
          maxLength: 11,
          pattern: "^[A-Za-z0-9]{11}$",
          example: "HDFC0001234",
        },
        bankCity: { type: "string" as const, nullable: true, maxLength: 100 },
        bankState: { type: "string" as const, nullable: true, maxLength: 100 },
        transferModes: {
          type: "array" as const,
          nullable: true,
          items: { type: "string" as const, enum: ["NEFT", "RTGS", "IMPS", "UPI"] },
        },
        taxType: { type: "string" as const, enum: BUSINESS_TAX_TYPES, default: "GST" },
      },
    },
    BusinessSettings: {
      type: "object" as const,
      description:
        "Effective values for document numbering. Invoice types each have their own prefix and FY start sequence; sale invoice uses invoicePrefix. Receipts/payments use receipt/payment fields.",
      properties: {
        invoicePrefix: {
          type: "string" as const,
          example: "INV",
          description: "SALE_INVOICE",
        },
        invoiceSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          description: "Baseline for first SALE_INVOICE number in a new FY (e.g. 1 → INV-000001)",
        },
        saleReturnPrefix: { type: "string" as const, example: "SR", description: "SALE_RETURN" },
        saleReturnSequenceStart: { type: "integer" as const, minimum: 1 },
        purchaseInvoicePrefix: {
          type: "string" as const,
          example: "PINV",
          description: "PURCHASE_INVOICE",
        },
        purchaseInvoiceSequenceStart: { type: "integer" as const, minimum: 1 },
        purchaseReturnPrefix: {
          type: "string" as const,
          example: "PRT",
          description: "PURCHASE_RETURN",
        },
        purchaseReturnSequenceStart: { type: "integer" as const, minimum: 1 },
        receiptPrefix: { type: "string" as const, example: "REC" },
        receiptSequenceStart: { type: "integer" as const, minimum: 1 },
        paymentPrefix: { type: "string" as const, example: "PAY" },
        paymentSequenceStart: { type: "integer" as const, minimum: 1 },
        defaultDueDays: {
          type: "integer" as const,
          nullable: true,
          description: "If set, draft invoices without dueDate get invoiceDate + N days",
        },
        defaultSellingPriceMarginPercent: {
          type: "string" as const,
          nullable: true,
          example: "20.00",
          description:
            "Purchase bills: default % markup on line unit cost for list/selling price when a line omits `sellingPrice`. Invoice body `sellingPriceMarginPercent` overrides for that document.",
        },
        financialYearStartMonth: {
          type: "integer" as const,
          minimum: 1,
          maximum: 12,
          example: 4,
          description: "Month when FY starts for document numbering",
        },
        financialYearStartMonthSource: {
          type: "string" as const,
          enum: ["business_settings", "business_profile"],
        },
        businessProfileFinancialYearStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 12,
          description: "FY start on business profile (used when settings override is null)",
        },
      },
    },
    UpdateBusinessSettings: {
      type: "object" as const,
      description: "At least one property required. Null clears stored override.",
      properties: {
        invoicePrefix: { type: "string" as const, maxLength: 20, nullable: true },
        invoiceSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        saleReturnPrefix: { type: "string" as const, maxLength: 20, nullable: true },
        saleReturnSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        purchaseInvoicePrefix: { type: "string" as const, maxLength: 20, nullable: true },
        purchaseInvoiceSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        purchaseReturnPrefix: { type: "string" as const, maxLength: 20, nullable: true },
        purchaseReturnSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        receiptPrefix: { type: "string" as const, maxLength: 20, nullable: true },
        receiptSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        paymentPrefix: { type: "string" as const, maxLength: 20, nullable: true },
        paymentSequenceStart: {
          type: "integer" as const,
          minimum: 1,
          maximum: 999999,
          nullable: true,
        },
        defaultDueDays: { type: "integer" as const, minimum: 0, maximum: 366, nullable: true },
        defaultSellingPriceMarginPercent: {
          type: "string" as const,
          nullable: true,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          description: "Non-negative decimal string; null clears the default margin",
        },
        financialYearStartMonth: {
          type: "integer" as const,
          minimum: 1,
          maximum: 12,
          nullable: true,
        },
      },
    },
    DashboardMetrics: {
      type: "object" as const,
      description:
        "GET /api/business/dashboard `data`. Supports optional `filter` query param: `monthly` (default — current calendar month) or `overall` (all-time). Sale widgets use SALE_INVOICE / SALE_RETURN only. India → Asia/Kolkata else UTC for day/month KPIs. `cashAndBankBalance` = receipts minus outbound payments (proxy). `monthProfit` = period sales − purchases − expense payouts; `grossMarginPercent` pre-expense. `summaryPurchase` includes purchase invoices plus manually added stock (ADD_STOCK) cost. `stockPulse`: dead stock 90d without SALE; fast-moving ≥5 units in 30d.",
      required: [
        "business",
        "totalInvoices",
        "totalRevenue",
        "totalInvoicedGross",
        "totalCredited",
        "totalRevenueNet",
        "totalPaid",
        "totalOutstanding",
        "totalReceivables",
        "totalAdvanceBalance",
        "netOutstanding",
        "totalItems",
        "totalParties",
        "revenueByMonth",
        "topItems",
        "topCustomers",
        "invoiceStatusBreakdown",
        "paymentStatusBreakdown",
        "recentInvoices",
      ],
      properties: {
        business: {
          type: "object" as const,
          required: ["id", "name", "taxType"],
          properties: {
            id: { type: "integer" as const },
            name: { type: "string" as const },
            gstin: { type: "string" as const, nullable: true },
            taxType: { type: "string" as const, enum: BUSINESS_TAX_TYPES },
          },
        },
        totalInvoices: {
          type: "integer" as const,
          example: 150,
          description: "Count of FINAL sale invoices and sale returns (excludes purchase bills)",
        },
        totalRevenue: {
          type: "number" as const,
          example: 250000.5,
          description:
            "FINAL sale-side invoice net (SALE_INVOICE minus SALE_RETURN) reduced by FINAL credit notes",
        },
        totalInvoicedGross: {
          type: "number" as const,
          example: 270000.5,
          description:
            "Gross FINAL sale-side net (SALE_INVOICE minus SALE_RETURN) before credit notes",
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
          description: "Sum of all PAYMENT credits on the party ledger for this business",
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
          description:
            "Outstanding on FINAL SALE_INVOICE documents only (sum of invoice total - paid amount for customer dues)",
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
        totalItems: {
          type: "integer" as const,
          example: 45,
          description: "Active items in catalog for this business",
        },
        totalParties: {
          type: "integer" as const,
          example: 30,
          description: "Active parties for this business",
        },
        revenueByMonth: {
          type: "array" as const,
          description:
            "Trailing 12 months: net sale revenue per month after subtracting credit notes posted in that month; invoiceCount = distinct FINAL sale-side invoices in the month.",
          items: {
            type: "object" as const,
            required: ["month", "revenue", "invoiceCount"],
            properties: {
              month: { type: "string" as const, example: "2026-01" },
              revenue: { type: "number" as const, example: 25000.0 },
              invoiceCount: { type: "integer" as const, example: 15 },
            },
          },
        },
        topItems: {
          type: "array" as const,
          description: "Top items by net sale line totals (FINAL sale invoices and returns)",
          items: {
            type: "object" as const,
            required: ["itemId", "itemName", "totalRevenue", "totalQuantity"],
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
            required: ["partyId", "partyName", "totalRevenue"],
            properties: {
              partyId: { type: "integer" as const },
              partyName: { type: "string" as const, example: "ABC Industries" },
              totalRevenue: { type: "number" as const, example: 75000.0 },
              invoiceCount: { type: "integer" as const, example: 25 },
              totalOutstanding: { type: "number" as const },
            },
          },
        },
        invoiceStatusBreakdown: {
          type: "array" as const,
          description: "Sale-side documents only (SALE_INVOICE, SALE_RETURN)",
          items: {
            type: "object" as const,
            required: ["status", "count", "totalAmount"],
            properties: {
              status: { type: "string" as const, enum: INVOICE_STATUSES, example: "FINAL" },
              count: { type: "integer" as const, example: 120 },
              totalAmount: { type: "number" as const, example: 180000.0 },
            },
          },
        },
        paymentStatusBreakdown: {
          type: "array" as const,
          items: {
            type: "object" as const,
            required: ["status", "count", "totalAmount", "totalPaid"],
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
            "FINAL sale-side invoices only: paid_amount vs total_amount (not ledger-derived)",
        },
        recentInvoices: {
          type: "array" as const,
          description: "Latest sale invoices and sale returns (purchase bills excluded)",
          items: {
            type: "object" as const,
            required: [
              "id",
              "invoiceNumber",
              "invoiceDate",
              "partyName",
              "totalAmount",
              "paidAmount",
              "status",
            ],
            properties: {
              id: { type: "integer" as const },
              invoiceNumber: { type: "string" as const, example: "INV-2026-001" },
              invoiceDate: { type: "string" as const, format: "date-time" },
              partyName: { type: "string" as const, example: "XYZ Corp" },
              totalAmount: { type: "number" as const, example: 5000.0 },
              paidAmount: { type: "number" as const, example: 2500.0 },
              status: { type: "string" as const, enum: INVOICE_STATUSES, example: "FINAL" },
            },
          },
        },
        filter: {
          type: "string" as const,
          enum: ["monthly", "overall"],
          nullable: true,
          description:
            "`monthly` = current calendar month KPIs; `overall` = all-time KPIs; `null` = default (monthly).",
        },
        snapshotDate: { type: "string" as const, format: "date" },
        todaySales: {
          type: "number" as const,
          description: "Always today's sales regardless of filter.",
        },
        monthSales: {
          type: "number" as const,
          description:
            "Net sales (invoices − credit notes) for the period: current month when filter=monthly/null, all-time when filter=overall.",
        },
        totalPayables: { type: "number" as const },
        overdueReceivables: {
          type: "number" as const,
          description:
            "Overdue outstanding from FINAL SALE_INVOICE documents only (past due date, positive unpaid residual)",
        },
        overduePayables: {
          type: "number" as const,
          description:
            "Overdue outstanding on FINAL PURCHASE_INVOICE documents only (past due date, positive unpaid residual)",
        },
        cashAndBankBalance: {
          type: "number" as const,
          description:
            "Net cashflow proxy (total receipts - outbound payments), not ledger closing cash/bank",
        },
        monthProfit: {
          type: "number" as const,
          description:
            "Net profit (sales − purchases − expenses) for the period. Scope follows `filter`.",
        },
        salesVsPurchaseByMonth: {
          type: "array" as const,
          items: {
            type: "object" as const,
            required: ["month", "sales", "purchase"],
            properties: {
              month: { type: "string" as const, example: "Apr 2026" },
              sales: { type: "number" as const },
              purchase: { type: "number" as const },
            },
          },
        },
        topVendors: {
          type: "array" as const,
          items: {
            type: "object" as const,
            required: ["partyId", "partyName", "totalPayable"],
            properties: {
              partyId: { type: "integer" as const },
              partyName: { type: "string" as const },
              totalPayable: { type: "number" as const },
              documentCount: { type: "integer" as const },
            },
          },
        },
        stockPulse: {
          type: "object" as const,
          required: ["lowStockCount", "outOfStockCount", "deadStockCount", "fastMovingCount"],
          properties: {
            lowStockCount: { type: "integer" as const },
            outOfStockCount: { type: "integer" as const },
            deadStockCount: { type: "integer" as const },
            fastMovingCount: { type: "integer" as const },
          },
        },
        recentLedgerActivity: {
          type: "array" as const,
          items: {
            type: "object" as const,
            required: ["id", "occurredAt", "entryType", "partyName", "amount"],
            properties: {
              id: { type: "integer" as const },
              occurredAt: { type: "string" as const, format: "date-time" },
              entryType: { type: "string" as const, example: "SALE_INVOICE" },
              partyName: { type: "string" as const },
              amount: { type: "number" as const },
              mode: { type: "string" as const, nullable: true },
            },
          },
        },
        summaryPurchase: {
          type: "number" as const,
          description:
            "Total purchase cost for the period: purchase invoices (net of returns) plus manually added stock (ADD_STOCK) entry costs. Scope follows `filter`.",
        },
        summaryProfit: { type: "number" as const },
        grossMarginPercent: {
          type: "number" as const,
          description:
            "Gross margin % = (sales − purchases) / sales × 100. Scope follows `filter`.",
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
            "Minimum stock level: when on-hand quantity falls below this, a LOW_STOCK alert is created. Null = no alert. STOCK items only.",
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
          description: "Minimum stock level before a low-stock alert is created.",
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
        "Business-wise alert (e.g. low stock). One unread LOW_STOCK per item when stock drops below minimum stock.",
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
    AlertsListData: {
      type: "object" as const,
      required: ["alerts", "count"] as const,
      properties: {
        alerts: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/Alert" },
        },
        count: { type: "integer" as const },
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
        entrySource: {
          type: "string" as const,
          enum: ["ADD_STOCK", "PURCHASE_INVOICE"],
          description:
            "ADD_STOCK = manual add-stock; PURCHASE_INVOICE = batch created when a purchase invoice is finalized.",
        },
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
          description:
            "Net units out of this batch: opening quantity + adjustments minus on-hand (ledger sum). Null for SERVICE.",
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
    StockEntriesByItemData: {
      type: "object" as const,
      required: ["entries", "count"] as const,
      properties: {
        entries: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/StockEntry" },
        },
        count: { type: "integer" as const },
      },
    },
    StockLedgerListData: {
      type: "object" as const,
      required: ["ledger", "count"] as const,
      properties: {
        ledger: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/StockMovement" },
        },
        count: { type: "integer" as const },
      },
    },
    ItemsListData: {
      type: "object" as const,
      required: ["items", "count", "total"] as const,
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
    UnitsListData: {
      type: "object" as const,
      required: ["units", "count"] as const,
      properties: {
        units: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/Unit" },
        },
        count: { type: "integer" as const },
      },
    },
    CategoriesListData: {
      type: "object" as const,
      required: ["categories", "count"] as const,
      properties: {
        categories: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/Category" },
        },
        count: { type: "integer" as const },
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
      required: ["quantity", "reason", "stockEntryId"],
      description:
        "OWNER-only operation. Item ID comes from path (/items/:itemId/adjust-stock). Quantity bounded to ±10,000 per adjustment. stockEntryId is required so the adjustment applies to a specific batch and stays consistent with item-level stock.",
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
            "Required. Stock entry (batch) this adjustment applies to; must belong to this item. Use batch id from GET /items/stock-entries or GET /items/:itemId/stock-entries.",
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
          pattern: "^-?\\d+(\\.\\d{1,2})?$",
          description:
            "Signed opening balance. Positive means party owes us; negative means we owe the party.",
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
    PartyConsignee: {
      type: "object" as const,
      description:
        "Delivery / consignee record: alternate address and contact for a party (multiple allowed).",
      properties: {
        id: { type: "integer" as const },
        partyId: { type: "integer" as const },
        label: {
          type: "string" as const,
          nullable: true,
          description: 'Optional tag, e.g. "Home", "Office", "Site-2".',
        },
        consigneeName: {
          type: "string" as const,
          description: "Person receiving delivery at this location.",
        },
        phone: { type: "string" as const, nullable: true },
        email: { type: "string" as const, format: "email", nullable: true },
        address: { type: "string" as const },
        city: { type: "string" as const, nullable: true },
        state: { type: "string" as const, nullable: true },
        postalCode: { type: "string" as const, nullable: true },
        isDefault: {
          type: "boolean" as const,
          description:
            "At most one default per party; first consignee becomes default automatically.",
        },
        sortOrder: { type: "integer" as const },
        createdAt: { type: "string" as const, format: "date-time" },
        updatedAt: { type: "string" as const, format: "date-time" },
      },
    },
    CreatePartyConsignee: {
      type: "object" as const,
      required: ["consigneeName", "address"],
      properties: {
        label: { type: "string" as const, nullable: true },
        consigneeName: { type: "string" as const },
        phone: { type: "string" as const, nullable: true },
        email: { type: "string" as const, format: "email", nullable: true },
        address: { type: "string" as const },
        city: { type: "string" as const, nullable: true },
        state: { type: "string" as const, nullable: true },
        postalCode: { type: "string" as const, nullable: true },
        isDefault: { type: "boolean" as const },
        sortOrder: { type: "integer" as const },
      },
    },
    UpdatePartyConsignee: {
      type: "object" as const,
      description: "All fields optional; only supplied fields are updated.",
      properties: {
        label: { type: "string" as const, nullable: true },
        consigneeName: { type: "string" as const },
        phone: { type: "string" as const, nullable: true },
        email: { type: "string" as const, format: "email", nullable: true },
        address: { type: "string" as const },
        city: { type: "string" as const, nullable: true },
        state: { type: "string" as const, nullable: true },
        postalCode: { type: "string" as const, nullable: true },
        isDefault: { type: "boolean" as const },
        sortOrder: { type: "integer" as const },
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
        consignees: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/PartyConsignee" },
          description:
            "Always present. Filled on GET /parties/{partyId}; defaults to empty array in list/create/update responses.",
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
    PartiesListData: {
      type: "object" as const,
      required: ["parties", "count"] as const,
      properties: {
        parties: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/Party" },
        },
        count: { type: "integer" as const },
      },
    },
    PartyConsigneesListData: {
      type: "object" as const,
      required: ["consignees"] as const,
      properties: {
        consignees: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/PartyConsignee" },
        },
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
      description:
        "Party advance/on-account: creates a **receipt** with no invoice allocations (full amount unallocated until tagged via PUT /api/receipts/:id/allocations).",
      properties: {
        id: { type: "integer" as const },
        receiptNumber: { type: "string" as const, example: "REC-000001" },
        partyId: { type: "integer" as const },
        totalAmount: { type: "string" as const, example: "5000.00" },
        allocatedAmount: { type: "string" as const, example: "0.00" },
        unallocatedAmount: { type: "string" as const, example: "5000.00" },
        openingBalanceSettlementAmount: {
          type: "string" as const,
          example: "0.00",
          description: "Portion tagged against customer debit opening; usually zero on advances.",
        },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        receivedAt: { type: "string" as const, format: "date-time" },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    ReceiptAllocationRequestItem: {
      type: "object" as const,
      required: ["invoiceId", "amount"],
      properties: {
        invoiceId: { type: "integer" as const, example: 12 },
        amount: { type: "string" as const, pattern: "^\\d+(\\.\\d{1,2})?$", example: "1000.00" },
      },
    },
    CreateReceiptRequest: {
      type: "object" as const,
      required: ["partyId", "totalAmount", "paymentMethod"],
      properties: {
        partyId: { type: "integer" as const },
        totalAmount: {
          type: "string" as const,
          description: "Must be > 0. Sum of allocations cannot exceed this.",
        },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const },
        notes: { type: "string" as const },
        receivedAt: {
          type: "string" as const,
          format: "date-time",
          description: "ISO datetime; defaults to now.",
        },
        allocations: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ReceiptAllocationRequestItem" },
          description: "Optional initial tagging to FINAL invoices of the same party.",
        },
        openingBalanceSettlementAmount: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          example: "30000.00",
          description:
            "Optional: amount from this receipt to tag as settling customer **debit** opening (receivable). Sum with invoice allocations must not exceed totalAmount. Party-wide tags cannot exceed net opening from ledger.",
        },
      },
    },
    SetReceiptAllocationsRequest: {
      type: "object" as const,
      required: ["allocations"],
      properties: {
        allocations: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ReceiptAllocationRequestItem" },
          description:
            "Replaces all invoice allocations. Omit openingBalanceSettlementAmount to leave the current opening tag unchanged.",
        },
        openingBalanceSettlementAmount: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          example: "30000.00",
          description:
            "Amount tagged against customer debit opening on this receipt. With invoice lines, sum must not exceed receipt total. Omit to preserve existing value.",
        },
      },
    },
    ReceiptAllocationDetail: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        invoiceId: { type: "integer" as const },
        amount: { type: "string" as const },
        invoiceNumber: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    ReceiptDetail: {
      type: "object" as const,
      description: "Receipt (money-in) with per-invoice allocations.",
      properties: {
        id: { type: "integer" as const },
        receiptNumber: { type: "string" as const },
        financialYear: { type: "string" as const, example: "2025-2026" },
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const, nullable: true },
        totalAmount: { type: "string" as const },
        allocatedAmount: { type: "string" as const },
        unallocatedAmount: { type: "string" as const },
        openingBalanceSettlementAmount: {
          type: "string" as const,
          description: "Tagged against customer debit opening (not allocated to an invoice).",
        },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        receivedAt: { type: "string" as const, format: "date-time" },
        createdAt: { type: "string" as const, format: "date-time" },
        allocations: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ReceiptAllocationDetail" },
        },
      },
    },
    ReceiptSummary: {
      type: "object" as const,
      description: "Receipt row in list (no allocation line items).",
      properties: {
        id: { type: "integer" as const },
        receiptNumber: { type: "string" as const },
        financialYear: { type: "string" as const },
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const, nullable: true },
        totalAmount: { type: "string" as const },
        allocatedAmount: { type: "string" as const },
        unallocatedAmount: { type: "string" as const },
        openingBalanceSettlementAmount: { type: "string" as const },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        receivedAt: { type: "string" as const, format: "date-time" },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    ReceiptsListData: {
      type: "object" as const,
      required: ["receipts", "page", "pageSize", "count"] as const,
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
    OpenInvoiceForParty: {
      type: "object" as const,
      description:
        "Only SALE_INVOICE (customer receivables). Sale returns are not listed — refunds use outbound payments.",
      properties: {
        id: { type: "integer" as const },
        invoiceNumber: { type: "string" as const },
        invoiceDate: { type: "string" as const, format: "date-time" },
        totalAmount: { type: "string" as const },
        paidAmount: { type: "string" as const },
        dueAmount: { type: "string" as const },
        status: { type: "string" as const, enum: ["FINAL"] },
        invoiceType: { type: "string" as const, enum: ["SALE_INVOICE"] },
      },
    },
    ReceiptDetailWithOpenInvoices: {
      type: "object" as const,
      description: "GET receipt: detail plus party’s open FINAL invoices (for allocation UI).",
      allOf: [
        { $ref: "#/components/schemas/ReceiptDetail" },
        {
          type: "object" as const,
          properties: {
            openInvoicesForParty: {
              type: "array" as const,
              items: { $ref: "#/components/schemas/OpenInvoiceForParty" },
            },
          },
        },
      ],
    },
    PdfSignedUrlResponse: {
      type: "object" as const,
      properties: {
        downloadUrl: {
          type: "string" as const,
          nullable: true,
          description: "Signed URL when storage is configured.",
        },
        generatedAt: { type: "string" as const, format: "date-time" },
        storageConfigured: { type: "boolean" as const },
      },
    },
    InvoicePaymentRecorded: {
      type: "object" as const,
      description:
        "POST invoice payment: new receipt; amount applied to this invoice up to due; remainder unallocated on receipt.",
      properties: {
        receipt: {
          type: "object" as const,
          properties: {
            id: { type: "integer" as const },
            receiptNumber: { type: "string" as const },
            totalAmount: { type: "string" as const },
            unallocatedAmount: { type: "string" as const },
            paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
            referenceNumber: { type: "string" as const, nullable: true },
            notes: { type: "string" as const, nullable: true },
            receivedAt: { type: "string" as const, format: "date-time" },
            createdAt: { type: "string" as const, format: "date-time" },
          },
        },
        allocatedToThisInvoice: { type: "string" as const, example: "5000.00" },
        invoicePaidAmountAfter: { type: "string" as const },
        partyId: { type: "integer" as const },
      },
    },
    InvoiceSupplierPaymentRecorded: {
      type: "object" as const,
      description:
        "POST supplier payment on a purchase bill: outbound PARTY_PAYMENT voucher; amount must not exceed balance due (partial payments allowed until fully paid).",
      properties: {
        payment: { $ref: "#/components/schemas/OutboundPayment" },
        allocatedToThisInvoice: { type: "string" as const, example: "5000.00" },
        invoicePaidAmountAfter: { type: "string" as const },
        partyId: { type: "integer" as const },
      },
    },
    CreateOutboundPaymentRequest: {
      type: "object" as const,
      required: ["category", "amount", "paymentMethod"],
      properties: {
        category: { type: "string" as const, enum: OUTBOUND_PAYMENT_CATEGORIES },
        amount: { type: "string" as const, description: "Must be > 0." },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const },
        notes: { type: "string" as const },
        partyId: {
          type: "integer" as const,
          description: "Required for SALE_RETURN_REFUND and PARTY_PAYMENT.",
        },
        invoiceId: {
          type: "integer" as const,
          description:
            "Required for SALE_RETURN_REFUND. For PARTY_PAYMENT, optional: when set, must be a finalized PURCHASE_INVOICE for partyId; updates invoice paid_amount (partial payments ok). Omit for on-account supplier payment.",
        },
        payeeName: { type: "string" as const, description: "Required for EXPENSE (paid to)." },
        expenseCategory: { type: "string" as const },
        paidAt: { type: "string" as const, format: "date-time" },
      },
    },
    OutboundPayment: {
      type: "object" as const,
      description: "Money-out voucher (refund, party payout, or expense).",
      properties: {
        id: { type: "integer" as const },
        category: { type: "string" as const, enum: OUTBOUND_PAYMENT_CATEGORIES },
        paymentNumber: { type: "string" as const, nullable: true },
        partyId: { type: "integer" as const, nullable: true },
        invoiceId: { type: "integer" as const, nullable: true },
        amount: { type: "string" as const },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        payeeName: { type: "string" as const, nullable: true },
        expenseCategory: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    OutboundPaymentsListData: {
      type: "object" as const,
      required: ["payments", "page", "pageSize", "count"] as const,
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
    MarkInvoicePartyNotification: {
      type: "object" as const,
      description:
        "Optional metadata stored on the communication row. Channel is fixed per endpoint (reminder → email, sent → WhatsApp stub).",
      properties: {
        metadata: {
          description: "Arbitrary metadata for client-side tracking (merged into stored JSON).",
          type: "object" as const,
          additionalProperties: true,
          nullable: true,
        },
      },
    },
    InvoicePartyNotificationDelivery: {
      type: "object" as const,
      description: "Outcome of the delivery attempt (email send or WhatsApp stub).",
      properties: {
        channel: { type: "string" as const, enum: ["EMAIL", "WHATSAPP"] },
        outcome: {
          type: "string" as const,
          enum: ["sent", "failed", "skipped_integration_pending", "already_recorded_today"],
        },
        to: {
          type: "string" as const,
          description: "Recipient email or phone when applicable.",
        },
        message: { type: "string" as const, description: "Error text when outcome is failed." },
        messagePreview: {
          type: "string" as const,
          description: "Plain-text body for WhatsApp (or preview when integration pending).",
        },
      },
    },
    InvoiceCommunicationRecord: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        businessId: { type: "integer" as const },
        invoiceId: { type: "integer" as const },
        action: { type: "string" as const, enum: INVOICE_COMMUNICATION_ACTIONS },
        channel: { type: "string" as const, enum: INVOICE_COMMUNICATION_CHANNELS },
        metadata: { type: "object" as const, additionalProperties: true, nullable: true },
        actionDate: { type: "string" as const, format: "date" },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    InvoicePartyNotificationResult: {
      type: "object" as const,
      required: ["communication", "delivery"] as const,
      properties: {
        communication: { $ref: "#/components/schemas/InvoiceCommunicationRecord" },
        delivery: { $ref: "#/components/schemas/InvoicePartyNotificationDelivery" },
      },
    },
    InvoiceCommunicationsStatusData: {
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
    InvoicePdfDownloadData: {
      type: "object" as const,
      required: ["invoiceId", "invoiceNumber", "downloadUrl", "format", "filename"] as const,
      properties: {
        invoiceId: { type: "integer" as const },
        invoiceNumber: { type: "string" as const, example: "INV-000001" },
        downloadUrl: {
          type: "string" as const,
          nullable: true,
          description: "Signed URL when storage is configured.",
        },
        format: { type: "string" as const, example: "pdf" },
        filename: { type: "string" as const, example: "INV-000001.pdf" },
        generatedAt: {
          type: "string" as const,
          format: "date-time",
          nullable: true,
        },
        message: {
          type: "string" as const,
          nullable: true,
          description: "Present when storage is not configured.",
        },
      },
    },
    InvoiceItemInput: {
      type: "object" as const,
      required: ["quantity"],
      description:
        "Same object for sale and purchase. SALE_*: `stockEntryId` required; `unitPrice` optional (defaults from stock entry). PURCHASE_*: do not send `stockEntryId`. `itemName` and `unitPrice` required; optional `itemId` (catalog link for stock batches on finalize), `sellingPrice` (per-unit excl. line GST; sets batch selling price — if omitted, server fills from invoice `sellingPriceMarginPercent` or GET /business/settings `defaultSellingPriceMarginPercent`), `hsnCode`/`sacCode`/GST rates.",
      properties: {
        stockEntryId: {
          type: "integer" as const,
          example: 101,
          description: "SALE_INVOICE / SALE_RETURN only. Omit on purchase invoices.",
        },
        itemId: {
          type: "integer" as const,
          example: 12,
          description:
            "PURCHASE_* only. Optional catalog item id; when set, finalizing creates/updates inventory batch for that line.",
        },
        quantity: { type: "string" as const, pattern: "^\\d+(\\.\\d{1,2})?$", example: "5.00" },
        unitPrice: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          example: "999.99",
          description:
            "Required for purchase lines (cost rate). For sale lines, optional — defaults from stock entry selling price.",
        },
        sellingPrice: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          description:
            "PURCHASE_* only. Optional per-unit list/selling price excl. line GST. If omitted, derived as unitPrice + (unitPrice × margin%) using invoice margin or business default.",
        },
        sourceInvoiceItemId: {
          type: "integer" as const,
          description:
            "With `sourceInvoiceId` on SALE_RETURN or PURCHASE_RETURN: `invoice_items.id` of the original line; required per line for cumulative return quantity limits.",
        },
        discountPercent: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          example: "10.00",
        },
        itemName: {
          type: "string" as const,
          maxLength: 2000,
          description: "Required for purchase lines (vendor line text). Ignored for sale.",
        },
        hsnCode: { type: "string" as const, maxLength: 20 },
        sacCode: { type: "string" as const, maxLength: 20 },
        isTaxable: { type: "boolean" as const },
        cgstRate: {
          type: "string" as const,
          description:
            "If any GST rate is set, all three are used as entered (omitted → 0). On sale, item master applies when rates omitted; on purchase, omitted rates are zero.",
        },
        sgstRate: { type: "string" as const },
        igstRate: { type: "string" as const },
      },
    },
    CancelInvoice: {
      type: "object" as const,
      required: ["reason"],
      properties: {
        reason: {
          type: "string" as const,
          minLength: 3,
          maxLength: 2000,
          description: "Why this draft invoice is being cancelled",
          example: "Customer requested to void before approval",
        },
      },
    },
    CreateInvoice: {
      type: "object" as const,
      required: ["partyId", "invoiceDate", "items"],
      properties: {
        partyId: { type: "integer" as const, example: 1 },
        consigneeId: {
          type: "integer" as const,
          nullable: true,
          description:
            "Optional alternate delivery/vendor address id from party consignees. Null/omitted uses party primary address.",
        },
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
        sellingPriceMarginPercent: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          description:
            "PURCHASE_INVOICE / PURCHASE_RETURN: document-level % markup on line unit cost for default list/selling price when a line omits `sellingPrice`. Overrides GET /business/settings `defaultSellingPriceMarginPercent` for this invoice only.",
        },
        sourceInvoiceId: {
          type: "integer" as const,
          description:
            "SALE_RETURN: original SALE_INVOICE id. PURCHASE_RETURN: original PURCHASE_INVOICE id. When set, cumulative returns per line are capped (requires `sourceInvoiceItemId` per line).",
        },
        notes: { type: "string" as const },
        originalBillNumber: {
          type: "string" as const,
          maxLength: 100,
          description:
            "PURCHASE_INVOICE / PURCHASE_RETURN only: vendor's original bill / invoice number (free text, as printed on their document).",
        },
        originalBillDate: {
          type: "string" as const,
          format: "date",
          nullable: true,
          description: "Vendor's original bill date (YYYY-MM-DD or ISO datetime).",
        },
        paymentTermsDays: {
          type: "integer" as const,
          minimum: 0,
          maximum: 3650,
          nullable: true,
          description: "Net payment terms in days from vendor; informational alongside dueDate.",
        },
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
        partyConsigneeId: { type: "integer" as const, nullable: true },
        partyName: { type: "string" as const, nullable: true },
        partyRoleLabel: {
          type: "string" as const,
          enum: ["Customer", "Vendor"],
          description: "Frontend label helper based on invoice type.",
        },
        addressRoleLabel: {
          type: "string" as const,
          enum: ["Delivery Address", "Vendor Address"],
          description: "Frontend label helper based on invoice type.",
        },
        partyType: { type: "string" as const, nullable: true },
        partyPhone: { type: "string" as const, nullable: true },
        partyGstin: { type: "string" as const, nullable: true },
        consigneeName: { type: "string" as const, nullable: true },
        consigneePhone: { type: "string" as const, nullable: true },
        consigneeEmail: { type: "string" as const, nullable: true },
        consigneeAddress: { type: "string" as const, nullable: true },
        consigneeCity: { type: "string" as const, nullable: true },
        consigneeState: { type: "string" as const, nullable: true },
        consigneePostalCode: { type: "string" as const, nullable: true },
        invoiceDate: { type: "string" as const, format: "date-time" },
        dueDate: { type: "string" as const, format: "date-time", nullable: true },
        originalBillNumber: {
          type: "string" as const,
          nullable: true,
          description: "Vendor original bill number (purchase documents).",
        },
        originalBillDate: {
          type: "string" as const,
          format: "date-time",
          nullable: true,
          description: "Vendor original bill date.",
        },
        paymentTermsDays: {
          type: "integer" as const,
          nullable: true,
          description: "Vendor payment terms in days.",
        },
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
        sellingPriceMarginPercent: {
          type: "string" as const,
          nullable: true,
          description:
            "Purchase documents: effective % markup used for default line selling prices (invoice override or business default).",
        },
        sourceInvoiceId: {
          type: "integer" as const,
          nullable: true,
          description: "SALE_RETURN / PURCHASE_RETURN: original invoice id when linked.",
        },
        storagePath: { type: "string" as const, nullable: true },
        finalizedAt: { type: "string" as const, format: "date-time", nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
        updatedAt: { type: "string" as const, format: "date-time" },
        deletedAt: { type: "string" as const, format: "date-time", nullable: true },
        cancellationReason: {
          type: "string" as const,
          nullable: true,
          description: "Set when the invoice was cancelled (draft only)",
        },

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
    InvoicesListData: {
      type: "object" as const,
      required: ["invoices", "page", "pageSize", "count"] as const,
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
    InvoiceNextNumberData: {
      type: "object" as const,
      required: ["nextNumber", "financialYear", "invoiceType"] as const,
      properties: {
        nextNumber: { type: "string" as const, example: "INV-000003" },
        financialYear: { type: "string" as const, example: "2025-2026" },
        invoiceType: { type: "string" as const, enum: INVOICE_TYPES },
      },
    },
    InvoiceItem: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        itemId: { type: "integer" as const, nullable: true },
        stockEntryId: { type: "integer" as const, nullable: true },
        itemName: {
          type: "string" as const,
          nullable: true,
          description: "Resolved catalog name or stored vendor itemName",
        },
        hsnCode: { type: "string" as const, nullable: true },
        sacCode: { type: "string" as const, nullable: true },
        quantity: { type: "string" as const },
        unitPrice: { type: "string" as const },
        sellingPrice: {
          type: "string" as const,
          nullable: true,
          description: "Purchase lines: per-unit selling price excl. line GST.",
        },
        sourceInvoiceItemId: {
          type: "integer" as const,
          nullable: true,
          description: "SALE_RETURN / PURCHASE_RETURN: original line id when linked.",
        },
        quantityAlreadyReturned: {
          type: "string" as const,
          nullable: true,
          description:
            "Finalized SALE_INVOICE / PURCHASE_INVOICE only: qty already returned in finalized linked returns.",
        },
        quantityReturnableRemaining: {
          type: "string" as const,
          nullable: true,
          description:
            "Finalized SALE_INVOICE / PURCHASE_INVOICE only: max qty still returnable on this line.",
        },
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
      description:
        "Invoice with line items. `payments` merges legacy rows, receipt allocations to this invoice, and outbound sale-return refunds (see per-entry `source` / `type` in API responses).",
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
    AuditLogListData: {
      type: "object" as const,
      required: ["logs", "page", "pageSize", "count"] as const,
      properties: {
        logs: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/AuditLog" },
        },
        page: { type: "integer" as const, description: "Current page (1-indexed)" },
        pageSize: { type: "integer" as const },
        count: { type: "integer" as const, description: "Total matching rows (list endpoints)" },
      },
    },
    CreateCreditNote: {
      type: "object" as const,
      required: ["invoiceId", "amount"],
      properties: {
        invoiceId: {
          type: "integer" as const,
          example: 1,
          description: "Finalized SALE_INVOICE or SALE_RETURN this credit is issued against",
        },
        amount: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          example: "500.00",
          description:
            "Positive amount. Sum of all credit notes on this invoice cannot exceed invoice total. Posts party ledger immediately; allocate to sale invoices via PUT …/allocations.",
        },
        reason: { type: "string" as const, example: "Goods returned" },
      },
    },
    SetCreditNoteAllocations: {
      type: "object" as const,
      required: ["allocations"] as const,
      properties: {
        allocations: {
          type: "array" as const,
          items: {
            type: "object" as const,
            required: ["invoiceId", "amount"] as const,
            properties: {
              invoiceId: { type: "integer" as const },
              amount: { type: "string" as const, pattern: "^\\d+(\\.\\d{1,2})?$" },
            },
          },
        },
      },
    },
    CreditNoteAllocationLine: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        invoiceId: { type: "integer" as const },
        amount: { type: "string" as const },
        invoiceNumber: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    CreditNotePartySummary: {
      type: "object" as const,
      properties: {
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const, nullable: true },
        partyCode: { type: "string" as const, nullable: true },
        partyType: { type: "string" as const, nullable: true },
        partyPhone: { type: "string" as const, nullable: true },
        partyGstin: { type: "string" as const, nullable: true },
      },
    },
    CreditNote: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        businessId: { type: "integer" as const, description: "Owning business ID" },
        invoiceId: {
          type: "integer" as const,
          description: "Source invoice id this credit note was issued against",
        },
        sourceInvoiceNumber: {
          type: "string" as const,
          nullable: true,
          description: "Display number of the source invoice (same party as `party`)",
        },
        creditNoteNumber: { type: "string" as const, example: "CN-000001" },
        amount: {
          type: "string" as const,
          description: "Credit note total (face value), same idea as receipt totalAmount",
        },
        allocatedAmount: {
          type: "string" as const,
          description: "Sum applied to sale invoices via allocations",
        },
        unallocatedAmount: {
          type: "string" as const,
          description: "Remaining credit not yet applied to invoices (amount − allocatedAmount)",
        },
        reason: { type: "string" as const, nullable: true },
        status: { type: "string" as const, enum: [INVOICE_STATUSES[0], INVOICE_STATUSES[1]] },
        createdAt: { type: "string" as const, format: "date-time" },
        updatedAt: { type: "string" as const, format: "date-time" },
        deletedAt: { type: "string" as const, format: "date-time", nullable: true },
        party: {
          nullable: true,
          description: "Party from the source invoice; allocations must target this party only",
          allOf: [{ $ref: "#/components/schemas/CreditNotePartySummary" }],
        },
      },
    },
    CreditNoteDetail: {
      allOf: [
        { $ref: "#/components/schemas/CreditNote" },
        {
          type: "object" as const,
          properties: {
            allocations: {
              type: "array" as const,
              items: { $ref: "#/components/schemas/CreditNoteAllocationLine" },
            },
            openInvoicesForParty: {
              type: "array" as const,
              description: "Open finalized sale invoices for the same party (for allocation UI)",
              items: { type: "object" as const },
            },
          },
        },
      ],
    },
    CreditNotesListData: {
      type: "object" as const,
      required: ["creditNotes", "count"] as const,
      properties: {
        creditNotes: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/CreditNote" },
        },
        count: { type: "integer" as const },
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
        roleGroupId: { type: "integer" as const, nullable: true },
        roleGroupName: { type: "string" as const, nullable: true },
        isActive: { type: "boolean" as const },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    BusinessUsersListData: {
      type: "object" as const,
      required: ["users", "count"] as const,
      properties: {
        users: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/BusinessUser" },
        },
        count: { type: "integer" as const },
      },
    },
    CreateStaffRequest: {
      type: "object" as const,
      required: ["email", "roleGroupId"] as const,
      properties: {
        email: { type: "string" as const, format: "email" as const },
        roleGroupId: {
          type: "integer" as const,
          description: "Role group id for this business (from GET /api/business/role-groups).",
        },
        password: {
          type: "string" as const,
          minLength: 8,
          description:
            "Required when creating a new user or reactivating inactive STAFF. Omit when linking an existing BillBook account to this business (they keep their current password).",
        },
        firstName: { type: "string" as const },
        lastName: { type: "string" as const },
      },
    },
    UpdateStaffMembershipRequest: {
      type: "object" as const,
      properties: {
        isActive: { type: "boolean" as const },
        roleGroupId: {
          type: "integer" as const,
          description: "Reassign member to another role group (must belong to this business).",
        },
      },
      description: "Send at least one of isActive, roleGroupId.",
    },
    RoleGroup: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        businessId: { type: "integer" as const },
        name: { type: "string" as const },
        description: { type: "string" as const, nullable: true },
        isActive: { type: "boolean" as const },
        permissionKeys: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Assigned canonical `page.*` keys from the catalog.",
        },
        createdAt: { type: "string" as const, format: "date-time" },
        updatedAt: { type: "string" as const, format: "date-time" },
      },
    },
    CreateRoleGroupRequest: {
      type: "object" as const,
      required: ["name", "permissionKeys"] as const,
      properties: {
        name: { type: "string" as const },
        description: { type: "string" as const, nullable: true },
        isActive: { type: "boolean" as const },
        permissionKeys: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Page keys from the catalog (`page.*`).",
        },
      },
    },
    UpdateRoleGroupRequest: {
      type: "object" as const,
      properties: {
        name: { type: "string" as const },
        description: { type: "string" as const, nullable: true },
        isActive: { type: "boolean" as const },
        permissionKeys: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "Replace stored keys with this list (typically `page.*` keys).",
        },
      },
    },
    PermissionCatalogResponse: {
      type: "object" as const,
      properties: {
        keys: {
          type: "array" as const,
          items: { type: "string" as const },
          description: "All valid page keys (`page.*`) for this API version.",
        },
        catalog: {
          type: "array" as const,
          items: { type: "object" as const },
          description:
            "Nested tree for checkbox UI (folders and page leaves with label + description).",
        },
        pageImplies: {
          type: "object" as const,
          additionalProperties: {
            type: "array" as const,
            items: { type: "string" as const },
          },
          description:
            "Extra page keys implied for navigation (e.g. `page.role_groups_manage` implies `page.role_groups`).",
        },
        pageImpliesLegacyCapabilities: {
          type: "object" as const,
          additionalProperties: {
            type: "array" as const,
            items: { type: "string" as const },
          },
          description:
            "Optional fine-grained capability hints for broad pages (e.g. `page.stock` → summary/ledger caps). Server grants are defined by `PAGE_TO_CAPABILITIES`.",
        },
      },
    },
    RoleGroupsListData: {
      type: "object" as const,
      required: ["roleGroups"] as const,
      properties: {
        roleGroups: { type: "array" as const, items: { $ref: "#/components/schemas/RoleGroup" } },
      },
    },
    UpdateInvoice: {
      type: "object" as const,
      properties: {
        partyId: { type: "integer" as const },
        consigneeId: {
          type: "integer" as const,
          nullable: true,
          description:
            "Set selected party consignee id. Use null to clear and fallback to party primary address.",
        },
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
        sellingPriceMarginPercent: {
          type: "string" as const,
          pattern: "^\\d+(\\.\\d{1,2})?$",
          description:
            "Purchase documents: overrides business default margin when replacing line items; same semantics as create.",
        },
        sourceInvoiceId: {
          type: "integer" as const,
          nullable: true,
          description: "SALE_RETURN / PURCHASE_RETURN: link to original invoice; null clears.",
        },
        originalBillNumber: {
          type: "string" as const,
          nullable: true,
          description: "Purchase documents: vendor original bill no.; null clears.",
        },
        originalBillDate: {
          type: "string" as const,
          format: "date",
          nullable: true,
          description: "Purchase documents: vendor original bill date; null clears.",
        },
        paymentTermsDays: {
          type: "integer" as const,
          nullable: true,
          description: "Purchase documents: payment terms in days; null clears.",
        },
        items: {
          type: "array" as const,
          minItems: 1,
          description:
            "When provided, replaces all line items (same InvoiceItemInput rules as create). Totals are recalculated.",
          items: { $ref: "#/components/schemas/InvoiceItemInput" },
        },
      },
      description:
        "Only DRAFT invoices can be updated. Finalized and cancelled invoices are immutable. Sending `items` replaces all lines; party/discount/round-off changes also trigger recalculation.",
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
    GstExportData: {
      type: "object" as const,
      required: [
        "format",
        "exportedAt",
        "period",
        "summary",
        "monthlyBreakdown",
        "invoices",
        "invoiceCount",
      ] as const,
      properties: {
        format: { type: "string" as const, enum: ["json"] as const },
        exportedAt: { type: "string" as const, format: "date-time" },
        period: {
          type: "object" as const,
          required: ["startDate", "endDate"] as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        summary: {
          type: "object" as const,
          required: ["totalCgst", "totalSgst", "totalIgst"] as const,
          properties: {
            totalCgst: { type: "string" as const },
            totalSgst: { type: "string" as const },
            totalIgst: { type: "string" as const },
          },
        },
        monthlyBreakdown: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/GSTMonthlyBreakdown" },
        },
        invoices: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ItemizedTaxItem" },
        },
        invoiceCount: { type: "integer" as const },
      },
    },
    ReceiptRegisterRow: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        receiptNumber: { type: "string" as const },
        financialYear: { type: "string" as const },
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const },
        partyType: { type: "string" as const, enum: PARTY_TYPES },
        totalAmount: { type: "string" as const },
        allocatedAmount: {
          type: "string" as const,
          description:
            "Invoice allocation sum plus openingBalanceSettlementAmount (same as receipt list).",
        },
        unallocatedAmount: { type: "string" as const },
        openingBalanceSettlementAmount: {
          type: "string" as const,
          description: "Amount tagged against customer debit opening (not on a specific invoice).",
        },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        receivedAt: { type: "string" as const, format: "date-time" },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    ReceiptRegisterReport: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        limit: { type: "integer" as const },
        receipts: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ReceiptRegisterRow" },
        },
      },
    },
    InvoiceRegisterRow: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        invoiceNumber: { type: "string" as const },
        financialYear: { type: "string" as const, nullable: true },
        invoiceType: { type: "string" as const, enum: INVOICE_TYPES },
        partyId: { type: "integer" as const },
        partyCode: { type: "string" as const, nullable: true },
        partyName: { type: "string" as const },
        partyType: { type: "string" as const, enum: PARTY_TYPES },
        invoiceDate: { type: "string" as const, format: "date-time" },
        dueDate: { type: "string" as const, format: "date-time", nullable: true },
        status: { type: "string" as const, enum: INVOICE_STATUSES },
        subTotal: { type: "string" as const },
        taxableAmount: { type: "string" as const, nullable: true },
        cgstAmount: { type: "string" as const, nullable: true },
        sgstAmount: { type: "string" as const, nullable: true },
        igstAmount: { type: "string" as const, nullable: true },
        totalTax: { type: "string" as const, nullable: true },
        totalAmount: { type: "string" as const },
        paidAmount: { type: "string" as const },
        dueAmount: { type: "string" as const },
        originalBillNumber: { type: "string" as const, nullable: true },
        partyConsigneeId: { type: "integer" as const, nullable: true },
        consigneeName: { type: "string" as const, nullable: true },
        consigneePhone: { type: "string" as const, nullable: true },
        consigneeEmail: { type: "string" as const, nullable: true },
        consigneeAddress: { type: "string" as const, nullable: true },
        consigneeCity: { type: "string" as const, nullable: true },
        consigneeState: { type: "string" as const, nullable: true },
        consigneePostalCode: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    InvoiceRegisterReport: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        limit: { type: "integer" as const },
        invoices: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/InvoiceRegisterRow" },
        },
      },
    },
    DebtRegisterRow: {
      type: "object" as const,
      properties: {
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const },
        type: { type: "string" as const, enum: PARTY_TYPES },
        openingBalance: { type: "string" as const },
        totalInvoiced: { type: "string" as const },
        totalPaid: { type: "string" as const },
        totalCredited: { type: "string" as const },
        outstanding: { type: "string" as const },
      },
    },
    DebtRegisterReport: {
      type: "object" as const,
      properties: {
        limit: { type: "integer" as const },
        parties: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/DebtRegisterRow" },
        },
        summary: {
          type: "object" as const,
          properties: {
            debtorCount: { type: "integer" as const },
            totalReceivable: { type: "string" as const },
          },
        },
      },
    },
    PayablesRegisterRow: {
      type: "object" as const,
      properties: {
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const },
        type: { type: "string" as const, enum: PARTY_TYPES },
        openingBalance: { type: "string" as const },
        totalInvoiced: { type: "string" as const },
        totalPaid: { type: "string" as const },
        totalCredited: { type: "string" as const },
        payableAmount: { type: "string" as const },
      },
    },
    PayablesRegisterReport: {
      type: "object" as const,
      properties: {
        limit: { type: "integer" as const },
        parties: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/PayablesRegisterRow" },
        },
        summary: {
          type: "object" as const,
          properties: {
            creditorCount: { type: "integer" as const },
            totalPayable: { type: "string" as const },
          },
        },
      },
    },
    ReceivablesAgingLine: {
      type: "object" as const,
      properties: {
        invoiceId: { type: "integer" as const },
        invoiceNumber: { type: "string" as const },
        invoiceType: { type: "string" as const, enum: INVOICE_TYPES },
        partyId: { type: "integer" as const },
        partyCode: { type: "string" as const, nullable: true },
        partyName: { type: "string" as const },
        invoiceDate: { type: "string" as const, format: "date" },
        dueDate: { type: "string" as const, format: "date", nullable: true },
        totalAmount: { type: "string" as const },
        paidAmount: { type: "string" as const },
        dueAmount: { type: "string" as const },
        daysPastDue: { type: "integer" as const },
        agingBucket: {
          type: "string" as const,
          enum: ["CURRENT", "DAYS_1_30", "DAYS_31_60", "DAYS_61_90", "DAYS_91_PLUS"],
        },
      },
    },
    ReceivablesAgingReport: {
      type: "object" as const,
      properties: {
        asOf: { type: "string" as const, format: "date" },
        limit: { type: "integer" as const },
        lines: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/ReceivablesAgingLine" },
        },
        summary: {
          type: "object" as const,
          properties: {
            current: { type: "string" as const },
            days1to30: { type: "string" as const },
            days31to60: { type: "string" as const },
            days61to90: { type: "string" as const },
            days91plus: { type: "string" as const },
            totalDue: { type: "string" as const },
          },
        },
      },
    },
    CreditNoteRegisterRow: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        creditNoteNumber: { type: "string" as const },
        amount: { type: "string" as const },
        reason: { type: "string" as const, nullable: true },
        status: { type: "string" as const },
        affectsInventory: { type: "boolean" as const },
        invoiceId: { type: "integer" as const },
        invoiceNumber: { type: "string" as const },
        partyId: { type: "integer" as const },
        partyName: { type: "string" as const },
        partyCode: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    CreditNoteRegisterReport: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        limit: { type: "integer" as const },
        creditNotes: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/CreditNoteRegisterRow" },
        },
      },
    },
    PayoutRegisterRow: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        paymentNumber: { type: "string" as const, nullable: true },
        financialYear: { type: "string" as const, nullable: true },
        paymentCategory: {
          type: "string" as const,
          description: "Outbound category e.g. PARTY_PAYMENT, SALE_RETURN_REFUND, EXPENSE",
        },
        amount: { type: "string" as const },
        paymentMethod: { type: "string" as const, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        partyId: { type: "integer" as const, nullable: true },
        partyName: { type: "string" as const, nullable: true },
        invoiceId: { type: "integer" as const, nullable: true },
        payeeName: { type: "string" as const, nullable: true },
        expenseCategory: { type: "string" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    PayoutRegisterReport: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        limit: { type: "integer" as const },
        payouts: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/PayoutRegisterRow" },
        },
      },
    },
    TransactionRegisterRow: {
      type: "object" as const,
      properties: {
        id: { type: "integer" as const },
        kind: { type: "string" as const, enum: BUSINESS_TRANSACTION_KINDS },
        amount: { type: "string" as const },
        partyId: { type: "integer" as const, nullable: true },
        partyName: { type: "string" as const, nullable: true },
        referenceType: { type: "string" as const, nullable: true },
        referenceId: { type: "integer" as const, nullable: true },
        invoiceType: { type: "string" as const, nullable: true, enum: INVOICE_TYPES },
        invoiceNumber: { type: "string" as const, nullable: true },
        paymentCategory: {
          type: "string" as const,
          nullable: true,
          description:
            "Set for outbound payments (e.g. PARTY_PAYMENT, EXPENSE); null for receipts and invoice lines.",
        },
        paymentMethod: { type: "string" as const, nullable: true, enum: PAYMENT_METHODS },
        referenceNumber: { type: "string" as const, nullable: true },
        notes: { type: "string" as const, nullable: true },
        payeeName: { type: "string" as const, nullable: true },
        expenseCategory: { type: "string" as const, nullable: true },
        partyLedgerEntryId: { type: "integer" as const, nullable: true },
        createdAt: { type: "string" as const, format: "date-time" },
      },
    },
    AdminPlatformTransactionRow: {
      allOf: [
        { $ref: "#/components/schemas/TransactionRegisterRow" },
        {
          type: "object" as const,
          required: ["businessId", "businessName", "organizationCode"] as const,
          properties: {
            businessId: { type: "integer" as const },
            businessName: { type: "string" as const },
            organizationCode: { type: "string" as const, nullable: true },
          },
        },
      ],
    },
    AdminPlatformTransactionsReport: {
      type: "object" as const,
      properties: {
        period: {
          type: "object" as const,
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        limit: { type: "integer" as const },
        offset: { type: "integer" as const },
        total: { type: "integer" as const },
        transactions: {
          type: "array" as const,
          items: { $ref: "#/components/schemas/AdminPlatformTransactionRow" },
        },
      },
    },
    ReportsDashboard: {
      type: "object" as const,
      description:
        "Returned in `data` from GET /api/reports/dashboard. Invoice row: all non-deleted invoice types in `invoice_date` range. Receipts/payouts: in-range by receipt/payout time. `debt` / `payables`: current party-ledger snapshot (not scoped to the period). Amounts are decimal strings.",
      required: ["period", "receipts", "invoices", "payouts", "debt", "payables"],
      properties: {
        period: {
          type: "object" as const,
          required: ["startDate", "endDate"],
          properties: {
            startDate: { type: "string" as const, format: "date" },
            endDate: { type: "string" as const, format: "date" },
          },
        },
        receipts: {
          type: "object" as const,
          required: ["count", "totalAmount"],
          properties: {
            count: { type: "integer" as const },
            totalAmount: { type: "string" as const },
          },
        },
        invoices: {
          type: "object" as const,
          required: ["count", "totalAmount"],
          properties: {
            count: { type: "integer" as const },
            totalAmount: { type: "string" as const },
          },
        },
        payouts: {
          type: "object" as const,
          required: ["count", "totalAmount"],
          properties: {
            count: { type: "integer" as const },
            totalAmount: { type: "string" as const },
          },
        },
        debt: {
          type: "object" as const,
          required: ["totalReceivable", "debtorCount"],
          properties: {
            totalReceivable: {
              type: "string" as const,
              description: "Sum of positive party balances",
            },
            debtorCount: { type: "integer" as const },
          },
        },
        payables: {
          type: "object" as const,
          required: ["totalPayable", "creditorCount"],
          properties: {
            totalPayable: {
              type: "string" as const,
              description: "Sum of absolute negative party balances",
            },
            creditorCount: { type: "integer" as const },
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
} as const;
