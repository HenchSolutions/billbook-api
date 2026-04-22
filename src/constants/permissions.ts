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
    };

export const PERMISSION_CATALOG: PermissionCatalogNode[] = [
  {
    type: "folder",
    id: "business",
    label: "Business",
    children: [
      {
        type: "folder",
        id: "business_profile",
        label: "Profile & settings",
        children: [
          { type: "permission", key: "business.profile.view", label: "View profile" },
          { type: "permission", key: "business.profile.update", label: "Edit profile" },
          { type: "permission", key: "business.settings.view", label: "View settings" },
          { type: "permission", key: "business.settings.update", label: "Edit settings" },
        ],
      },
      {
        type: "folder",
        id: "business_types",
        label: "Business & industry types",
        children: [
          { type: "permission", key: "business.business_types.view", label: "View business types" },
          {
            type: "permission",
            key: "business.business_types.manage",
            label: "Manage custom business types",
          },
          {
            type: "permission",
            key: "business.industry_types.view",
            label: "View industry types",
          },
          {
            type: "permission",
            key: "business.industry_types.manage",
            label: "Manage custom industry types",
          },
        ],
      },
      { type: "permission", key: "business.dashboard.view", label: "Dashboard" },
      {
        type: "folder",
        id: "team",
        label: "Team",
        children: [
          { type: "permission", key: "business.team.view", label: "View team" },
          { type: "permission", key: "business.team.invite", label: "Invite members" },
          { type: "permission", key: "business.team.manage", label: "Manage members" },
          { type: "permission", key: "business.role_groups.view", label: "View role groups" },
          { type: "permission", key: "business.role_groups.manage", label: "Manage role groups" },
        ],
      },
    ],
  },
  {
    type: "folder",
    id: "invoices",
    label: "Invoices",
    children: [
      { type: "permission", key: "invoice.create", label: "Create" },
      { type: "permission", key: "invoice.view", label: "View" },
      { type: "permission", key: "invoice.update", label: "Edit drafts" },
      { type: "permission", key: "invoice.finalize", label: "Finalize" },
      { type: "permission", key: "invoice.cancel", label: "Cancel / delete draft" },
      { type: "permission", key: "invoice.payment.record", label: "Record payments" },
      { type: "permission", key: "invoice.communication", label: "Mark sent / reminder" },
      { type: "permission", key: "invoice.pdf", label: "Download PDF" },
    ],
  },
  {
    type: "folder",
    id: "items",
    label: "Items & stock",
    children: [
      { type: "permission", key: "item.create", label: "Create item" },
      { type: "permission", key: "item.view", label: "View items" },
      { type: "permission", key: "item.update", label: "Edit item" },
      { type: "permission", key: "item.delete", label: "Delete / deactivate item" },
      { type: "permission", key: "item.stock.view", label: "View stock & ledger" },
      { type: "permission", key: "item.stock.manage", label: "Add / edit stock entries" },
      { type: "permission", key: "item.adjust_stock", label: "Adjust stock" },
      { type: "permission", key: "item.unit.manage", label: "Manage custom units" },
      {
        type: "folder",
        id: "categories",
        label: "Categories",
        children: [
          { type: "permission", key: "item.category.create", label: "Create" },
          { type: "permission", key: "item.category.view", label: "View" },
          { type: "permission", key: "item.category.update", label: "Edit" },
          { type: "permission", key: "item.category.delete", label: "Delete" },
        ],
      },
    ],
  },
  {
    type: "folder",
    id: "parties",
    label: "Parties",
    children: [
      { type: "permission", key: "party.create", label: "Create" },
      { type: "permission", key: "party.view", label: "View" },
      { type: "permission", key: "party.update", label: "Edit" },
      { type: "permission", key: "party.delete", label: "Delete" },
      { type: "permission", key: "party.consignee.manage", label: "Manage consignees" },
      { type: "permission", key: "party.ledger.view", label: "View ledger" },
      { type: "permission", key: "party.payment.advance", label: "Record advance payment" },
      { type: "permission", key: "party.statement.view", label: "View statement" },
    ],
  },
  {
    type: "folder",
    id: "credit_notes",
    label: "Credit notes",
    children: [
      { type: "permission", key: "credit_note.create", label: "Create" },
      { type: "permission", key: "credit_note.view", label: "View" },
      { type: "permission", key: "credit_note.update", label: "Edit allocations" },
      { type: "permission", key: "credit_note.delete", label: "Delete" },
    ],
  },
  {
    type: "folder",
    id: "receipts_payments",
    label: "Receipts & payments",
    children: [
      { type: "permission", key: "receipt.create", label: "Create receipt" },
      { type: "permission", key: "receipt.view", label: "View receipts" },
      { type: "permission", key: "receipt.update_allocations", label: "Edit receipt allocations" },
      { type: "permission", key: "receipt.pdf", label: "Receipt PDF" },
      { type: "permission", key: "payment.outbound.create", label: "Create outbound payment" },
      { type: "permission", key: "payment.outbound.view", label: "View outbound payments" },
      { type: "permission", key: "payment.outbound.pdf", label: "Outbound payment PDF" },
    ],
  },
  {
    type: "folder",
    id: "reports",
    label: "Reports & tax",
    children: [
      { type: "permission", key: "reports.view", label: "Reports & registers" },
      { type: "permission", key: "tax.view", label: "GST / tax reports" },
    ],
  },
  {
    type: "folder",
    id: "alerts_audit",
    label: "Alerts & audit",
    children: [
      { type: "permission", key: "alerts.view", label: "View alerts" },
      { type: "permission", key: "alerts.manage", label: "Mark alerts read" },
      { type: "permission", key: "audit.view", label: "View audit log" },
    ],
  },
];
