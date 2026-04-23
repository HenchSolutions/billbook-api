/**
 * Granular platform permissions (RBAC). Keys are stable API contract for the frontend.
 * OWNER always has all keys; STAFF receive keys from their role group.
 */

export const PERMISSION_KEYS = [
  // Business & org
  "business.profile.view",
  "business.profile.update",
  "business.settings.view",
  "business.settings.update",
  "business.business_types.view",
  "business.business_types.manage",
  "business.industry_types.view",
  "business.industry_types.manage",
  "business.dashboard.view",
  "business.team.view",
  "business.team.invite",
  "business.team.manage",
  "business.role_groups.view",
  "business.role_groups.manage",

  // Invoices
  "invoice.create",
  "invoice.view",
  "invoice.update",
  "invoice.finalize",
  "invoice.cancel",
  "invoice.payment.record",
  "invoice.communication",
  "invoice.pdf",

  // Items & inventory
  "item.create",
  "item.view",
  "item.update",
  "item.delete",
  "item.stock.view",
  "item.stock.manage",
  "item.adjust_stock",
  "item.unit.manage",
  "item.category.create",
  "item.category.view",
  "item.category.update",
  "item.category.delete",

  // Parties
  "party.create",
  "party.view",
  "party.update",
  "party.delete",
  "party.consignee.manage",
  "party.ledger.view",
  "party.payment.advance",
  "party.statement.view",

  // Credit notes
  "credit_note.create",
  "credit_note.view",
  "credit_note.update",
  "credit_note.delete",

  // Receipts & outbound payments
  "receipt.create",
  "receipt.view",
  "receipt.update_allocations",
  "receipt.pdf",
  "payment.outbound.create",
  "payment.outbound.view",
  "payment.outbound.pdf",

  // Reporting & tax
  "reports.view",
  "tax.view",

  // Alerts
  "alerts.view",
  "alerts.manage",

  // Audit
  "audit.view",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_KEYS;

/** Full catalog as a Set — use `new Set(FULL_PERMISSION_KEY_SET)` per request if mutation is a concern. */
export const FULL_PERMISSION_KEY_SET = new Set<string>(ALL_PERMISSION_KEYS);

/** Permissions that existed for STAFF before RBAC (non-owner team members). */
export const DEFAULT_STAFF_ROLE_PERMISSIONS: readonly PermissionKey[] = [
  "business.profile.view",
  "business.settings.view",
  "business.business_types.view",
  "business.industry_types.view",
  "business.dashboard.view",

  "invoice.create",
  "invoice.view",
  "invoice.update",
  "invoice.payment.record",
  "invoice.communication",
  "invoice.pdf",

  "item.create",
  "item.view",
  "item.update",
  "item.stock.view",
  "item.stock.manage",
  "item.adjust_stock",
  "item.category.create",
  "item.category.view",
  "item.category.update",

  "party.create",
  "party.view",
  "party.update",
  "party.delete",
  "party.consignee.manage",
  "party.ledger.view",
  "party.payment.advance",
  "party.statement.view",

  "credit_note.create",
  "credit_note.view",
  "credit_note.update",

  "receipt.create",
  "receipt.view",
  "receipt.update_allocations",
  "receipt.pdf",
  "payment.outbound.create",
  "payment.outbound.view",
  "payment.outbound.pdf",

  "reports.view",
  "tax.view",

  "alerts.view",
  "alerts.manage",
];

export function isValidPermissionKey(key: string): key is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(key);
}

/** Nested catalog for building permission trees in the UI. */
export type PermissionCatalogNode =
  | {
      type: "folder";
      id: string;
      label: string;
      children: PermissionCatalogNode[];
    }
  | {
      type: "permission";
      key: PermissionKey;
      label: string;
      description: string;
    };

export const PERMISSION_CATALOG: PermissionCatalogNode[] = [
  {
    type: "folder",
    id: "overview",
    label: "Overview",
    children: [
      {
        type: "permission",
        key: "business.dashboard.view",
        label: "View dashboard",
        description: "Access the business dashboard and high-level KPI cards.",
      },
      {
        type: "permission",
        key: "alerts.view",
        label: "View alerts",
        description: "See alert lists such as low stock and operational warnings.",
      },
      {
        type: "permission",
        key: "alerts.manage",
        label: "Manage alerts",
        description: "Mark alerts as read and perform alert state-changing actions.",
      },
    ],
  },
  {
    type: "folder",
    id: "invoicing",
    label: "Invoicing",
    children: [
      {
        type: "permission",
        key: "invoice.view",
        label: "View invoices",
        description: "Open invoice lists and invoice detail pages.",
      },
      {
        type: "permission",
        key: "invoice.create",
        label: "Create invoices",
        description: "Create new sale, purchase, and return invoices.",
      },
      {
        type: "permission",
        key: "invoice.update",
        label: "Edit draft invoices",
        description: "Edit draft invoices before they are finalized.",
      },
      {
        type: "permission",
        key: "invoice.finalize",
        label: "Finalize invoices",
        description: "Lock draft invoices and post final accounting effects.",
      },
      {
        type: "permission",
        key: "invoice.cancel",
        label: "Cancel invoices",
        description: "Cancel or delete invoices when business rules allow.",
      },
      {
        type: "permission",
        key: "invoice.payment.record",
        label: "Record invoice payments",
        description: "Capture payment activity against invoices.",
      },
      {
        type: "permission",
        key: "invoice.communication",
        label: "Manage invoice communication",
        description: "Mark invoices as sent and trigger reminder flows.",
      },
      {
        type: "permission",
        key: "invoice.pdf",
        label: "Download invoice PDF",
        description: "Generate or download invoice PDF documents.",
      },
    ],
  },
  {
    type: "folder",
    id: "money_credit",
    label: "Money & credit",
    children: [
      {
        type: "permission",
        key: "receipt.view",
        label: "View receipts",
        description: "Open receipt lists and receipt details.",
      },
      {
        type: "permission",
        key: "receipt.create",
        label: "Create receipts",
        description: "Record incoming money receipts for parties.",
      },
      {
        type: "permission",
        key: "receipt.update_allocations",
        label: "Manage receipt allocations",
        description: "Allocate or reallocate receipts against invoices/opening balances.",
      },
      {
        type: "permission",
        key: "receipt.pdf",
        label: "Download receipt PDF",
        description: "Generate or download receipt PDF documents.",
      },
      {
        type: "permission",
        key: "payment.outbound.view",
        label: "View outbound payments",
        description: "Open outbound payment voucher lists and details.",
      },
      {
        type: "permission",
        key: "payment.outbound.create",
        label: "Create outbound payments",
        description: "Record payouts, refunds, and expense vouchers.",
      },
      {
        type: "permission",
        key: "payment.outbound.pdf",
        label: "Download payout PDF",
        description: "Generate or download outbound payment voucher PDFs.",
      },
      {
        type: "permission",
        key: "credit_note.view",
        label: "View credit notes",
        description: "Open credit note lists and detail pages.",
      },
      {
        type: "permission",
        key: "credit_note.create",
        label: "Create credit notes",
        description: "Issue credit notes against eligible source invoices.",
      },
      {
        type: "permission",
        key: "credit_note.update",
        label: "Edit credit note allocations",
        description: "Adjust credit note allocations and related links.",
      },
      {
        type: "permission",
        key: "credit_note.delete",
        label: "Delete credit notes",
        description: "Delete credit notes when business constraints allow.",
      },
    ],
  },
  {
    type: "folder",
    id: "catalog",
    label: "Catalog",
    children: [
      {
        type: "permission",
        key: "item.view",
        label: "View items",
        description: "Browse item catalog and item detail pages.",
      },
      {
        type: "permission",
        key: "item.create",
        label: "Create items",
        description: "Add new stock or service items to the catalog.",
      },
      {
        type: "permission",
        key: "item.update",
        label: "Edit items",
        description: "Update item master details and pricing fields.",
      },
      {
        type: "permission",
        key: "item.delete",
        label: "Delete or deactivate items",
        description: "Deactivate or remove items where supported.",
      },
      {
        type: "permission",
        key: "item.stock.view",
        label: "View stock",
        description: "Access stock summary, stock entries, and stock ledgers.",
      },
      {
        type: "permission",
        key: "item.stock.manage",
        label: "Manage stock entries",
        description: "Create and edit stock entry batches and stock entry pricing.",
      },
      {
        type: "permission",
        key: "item.adjust_stock",
        label: "Adjust stock quantity",
        description: "Post stock adjustment operations for correction scenarios.",
      },
      {
        type: "permission",
        key: "item.unit.manage",
        label: "Manage item units",
        description: "Create, edit, and delete custom unit definitions.",
      },
      {
        type: "permission",
        key: "item.category.view",
        label: "View categories",
        description: "See item categories used by the catalog.",
      },
      {
        type: "permission",
        key: "item.category.create",
        label: "Create categories",
        description: "Add new item categories for organization.",
      },
      {
        type: "permission",
        key: "item.category.update",
        label: "Edit categories",
        description: "Rename or update existing item categories.",
      },
      {
        type: "permission",
        key: "item.category.delete",
        label: "Delete categories",
        description: "Delete categories that are no longer needed.",
      },
    ],
  },
  {
    type: "folder",
    id: "parties",
    label: "Parties",
    children: [
      {
        type: "permission",
        key: "party.view",
        label: "View parties",
        description: "Open party list and party profile details.",
      },
      {
        type: "permission",
        key: "party.create",
        label: "Create parties",
        description: "Add new customer and supplier parties.",
      },
      {
        type: "permission",
        key: "party.update",
        label: "Edit parties",
        description: "Update party details and contact information.",
      },
      {
        type: "permission",
        key: "party.delete",
        label: "Delete parties",
        description: "Delete or deactivate parties where supported.",
      },
      {
        type: "permission",
        key: "party.consignee.manage",
        label: "Manage consignee addresses",
        description: "Create, edit, and remove party consignee/delivery addresses.",
      },
      {
        type: "permission",
        key: "party.ledger.view",
        label: "View party ledger",
        description: "Access ledger and balance endpoints for parties.",
      },
      {
        type: "permission",
        key: "party.payment.advance",
        label: "Record party advance payment",
        description: "Capture advance payments for parties.",
      },
      {
        type: "permission",
        key: "party.statement.view",
        label: "View party statements",
        description: "Generate and download party statements.",
      },
    ],
  },
  {
    type: "folder",
    id: "reports_tax",
    label: "Reports & tax",
    children: [
      {
        type: "permission",
        key: "reports.view",
        label: "View reports",
        description: "Access business reports, registers, and analytics exports.",
      },
      {
        type: "permission",
        key: "tax.view",
        label: "View tax reports",
        description: "Access GST/tax reports and tax summaries.",
      },
    ],
  },
  {
    type: "folder",
    id: "organization",
    label: "Organization",
    children: [
      {
        type: "permission",
        key: "business.profile.view",
        label: "View business profile",
        description: "Access organization profile information.",
      },
      {
        type: "permission",
        key: "business.profile.update",
        label: "Edit business profile",
        description: "Update business profile and registration details.",
      },
      {
        type: "permission",
        key: "business.settings.view",
        label: "View business settings",
        description: "Access business settings and numbering configuration.",
      },
      {
        type: "permission",
        key: "business.settings.update",
        label: "Edit business settings",
        description: "Update business settings and numbering configuration.",
      },
      {
        type: "permission",
        key: "business.business_types.view",
        label: "View business types",
        description: "View available business type options.",
      },
      {
        type: "permission",
        key: "business.business_types.manage",
        label: "Manage business types",
        description: "Create, update, and delete custom business types.",
      },
      {
        type: "permission",
        key: "business.industry_types.view",
        label: "View industry types",
        description: "View available industry type options.",
      },
      {
        type: "permission",
        key: "business.industry_types.manage",
        label: "Manage industry types",
        description: "Create, update, and delete custom industry types.",
      },
      {
        type: "permission",
        key: "business.team.view",
        label: "View team members",
        description: "See organization members and their assignments.",
      },
      {
        type: "permission",
        key: "business.team.invite",
        label: "Invite team members",
        description: "Invite new members to the organization.",
      },
      {
        type: "permission",
        key: "business.team.manage",
        label: "Manage team members",
        description: "Activate, deactivate, and update team memberships.",
      },
      {
        type: "permission",
        key: "business.role_groups.view",
        label: "View role groups",
        description: "View role groups and their permission mappings.",
      },
      {
        type: "permission",
        key: "business.role_groups.manage",
        label: "Manage role groups",
        description: "Create, update, and delete role groups.",
      },
      {
        type: "permission",
        key: "audit.view",
        label: "View audit log",
        description: "Access organization audit trail and activity history.",
      },
    ],
  },
];
