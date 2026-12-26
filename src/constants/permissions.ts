/**
 * **Pages (UI + DB):** `PAGE_PERMISSION_KEYS` — what the frontend assigns; stored on `role_group_permissions`.
 * Order matches the app client’s `ALL_PAGE_ACCESS_KEYS` (see `page-access.ts` on the frontend).
 * Report route → page key rules (see `route-permissions.ts` on the client): each register route uses one
 * `page.reports.*` key (e.g. debt register → `page.reports.debt_register`). Generic `/reports` and unmatched
 * report paths use `page.reports`. Payables register uses **`page.reports.payables_register`** only (DB rows
 * are migrated from the obsolete `page.reports.outstanding_payables` string). **Invoices:** deprecated
 * unified **`page.invoices`** may still be stored and expands to all four `page.invoices.*` lanes.
 *
 * **Capabilities (API):** `PERMISSION_KEYS` — what `requirePermission()` / `requireAnyPermission()` checks.
 *
 * **Rule:** Granting a page must include every capability that page’s flows call (pickers, linked
 * documents, PDFs, etc.). `PAGE_TO_CAPABILITIES` is the single map from page → capabilities; keep
 * it aligned when you add routes or embed new APIs on a screen. `assertEveryCapabilityIsCoveredBySomePage`
 * ensures no orphan capability exists without at least one page granting it (OWNER still gets all).
 *
 * **Stock:** `page.stock` implies `page.stock.overview` and `page.stock.ledger` for `buildEffectivePageKeys`
 * (staff `user.pages` / `user.permissions`). Capability-wise, `page.stock` still grants the full stock
 * bundle (summary + ledger + entries) so existing role groups that only stored `page.stock` keep the
 * same API access. Narrow screens use `page.stock.overview` / `page.stock.ledger` with
 * `item.stock.summary.view` / `item.stock.ledger.view` plus `item.stock.view` as needed.
 *
 * **Party ledgers:** `party.ledger.view` is legacy (treat as both customer and vendor ledger where a
 * single flag is still used). Prefer `party.ledger.customer.view` / `party.ledger.vendor.view` on new roles.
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
  "item.stock.summary.view",
  "item.stock.ledger.view",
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
  "party.ledger.customer.view",
  "party.ledger.vendor.view",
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

/** Capability string used by route middleware (`requirePermission`, etc.). */
export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_KEYS;

export const FULL_PERMISSION_KEY_SET = new Set<string>(ALL_PERMISSION_KEYS);

// --- Page keys (stored on role groups; must match frontend route ids) ---

/** Canonical page access keys (aligned with frontend `ALL_PAGE_ACCESS_KEYS` / role catalog order). */
export const PAGE_PERMISSION_KEYS = [
  "page.dashboard",
  "page.items",
  "page.stock",
  "page.stock.overview",
  "page.stock.ledger",
  "page.parties",
  "page.parties.ledger",
  "page.vendors",
  "page.vendors.ledger",
  "page.invoices.sales",
  "page.invoices.purchases",
  "page.invoices.sales_return",
  "page.invoices.purchase_return",
  "page.receipts",
  "page.credit_notes",
  "page.payments_outbound",
  "page.reports",
  "page.reports.sales_register",
  "page.reports.purchase_register",
  "page.reports.receipt_register",
  "page.reports.debt_register",
  "page.reports.item_register",
  "page.reports.payables_register",
  "page.profile",
  "page.settings",
  "page.team",
  "page.role_groups",
  "page.role_groups_manage",
  "page.tax",
  "page.audit_logs",
] as const;

export type PagePermissionKey = (typeof PAGE_PERMISSION_KEYS)[number];

export const ALL_PAGE_PERMISSION_KEYS: readonly PagePermissionKey[] = PAGE_PERMISSION_KEYS;

/** Only owners get these pages, even where an older role group still stores the key. */
const OWNER_ONLY_PAGE_KEYS: readonly string[] = ["page.settings"];

/** Pages an owner can give to a role group. */
export const GRANTABLE_PAGE_KEYS: readonly PagePermissionKey[] = PAGE_PERMISSION_KEYS.filter(
  (key) => !OWNER_ONLY_PAGE_KEYS.includes(key)
);

export function isPagePermissionKey(key: string): key is PagePermissionKey {
  return (PAGE_PERMISSION_KEYS as readonly string[]).includes(key);
}

/** Deprecated unified invoice hub key; expands to all four invoice lanes (matches app `page-access.ts`). */
export const LEGACY_UNIFIED_INVOICE_PAGE_KEY = "page.invoices";

export const PAGE_INVOICES_LEGACY_EXPANSION: readonly PagePermissionKey[] = [
  "page.invoices.sales",
  "page.invoices.purchases",
  "page.invoices.sales_return",
  "page.invoices.purchase_return",
];

function collectRoleGroupStoredPageKeys(raw: readonly string[], target: Set<string>): void {
  for (const k of raw) {
    if (OWNER_ONLY_PAGE_KEYS.includes(k)) continue;
    if (k === LEGACY_UNIFIED_INVOICE_PAGE_KEY) {
      for (const p of PAGE_INVOICES_LEGACY_EXPANSION) {
        target.add(p);
      }
      continue;
    }
    if (isPagePermissionKey(k)) target.add(k);
  }
}

/**
 * Implied page keys for clients (e.g. manage implies view for navigation).
 * Staff `user.pages` includes these after stored keys are merged. Capability expansion applies the same
 * implied keys before reading `PAGE_TO_CAPABILITIES`.
 */
export const PAGE_IMPLIES_PAGE_KEYS: Partial<
  Record<PagePermissionKey, readonly PagePermissionKey[]>
> = {
  "page.role_groups_manage": ["page.role_groups"],
  "page.stock": ["page.stock.overview", "page.stock.ledger"],
  /** Matches app `PAGE_IMPLIES_PAGE_KEYS`: item register screen expects stock overview in nav. */
  "page.reports.item_register": ["page.stock.overview"],
};

/**
 * Fine-grained capability hints for broad pages (returned as `pageImpliesLegacyCapabilities` on the catalog).
 * `page.stock` API access is fully covered by `PAGE_TO_CAPABILITIES["page.stock"]`.
 */
export const PAGE_IMPLIES_LEGACY_CAPABILITIES: Partial<
  Record<PagePermissionKey, readonly PermissionKey[]>
> = {
  "page.stock": ["item.stock.summary.view", "item.stock.ledger.view"],
};

/** Role group rows store canonical `page.*` keys plus deprecated `page.invoices` until data is migrated. */
export function isValidRoleGroupStoredKey(key: string): boolean {
  return isPagePermissionKey(key) || key === LEGACY_UNIFIED_INVOICE_PAGE_KEY;
}

function applyImpliedPageKeysToSet(base: Set<string>): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of [...base]) {
      const implied = PAGE_IMPLIES_PAGE_KEYS[p as PagePermissionKey];
      if (!implied) continue;
      for (const q of implied) {
        if (!base.has(q)) {
          base.add(q);
          changed = true;
        }
      }
    }
  }
}

export function buildEffectivePageKeys(
  role: "OWNER" | "STAFF" | "ADMIN",
  storedKeys: readonly string[] | undefined
): PagePermissionKey[] {
  if (role === "OWNER" || role === "ADMIN") {
    return [...ALL_PAGE_PERMISSION_KEYS];
  }
  const raw = storedKeys ?? [];
  const base = new Set<string>();

  collectRoleGroupStoredPageKeys(raw, base);

  applyImpliedPageKeysToSet(base);

  return [...base].sort() as PagePermissionKey[];
}

const INVOICE_CAPS: readonly PermissionKey[] = [
  "invoice.create",
  "invoice.view",
  "invoice.update",
  "invoice.finalize",
  "invoice.cancel",
  "invoice.payment.record",
  "invoice.communication",
  "invoice.pdf",
];

const PARTY_MASTER_CAPS: readonly PermissionKey[] = [
  "party.create",
  "party.view",
  "party.update",
  "party.delete",
  "party.consignee.manage",
  "party.payment.advance",
  "party.statement.view",
];

/** All ledger read capabilities (customer, vendor, and legacy combined). */
const PARTY_LEDGER_TRIPLE: readonly PermissionKey[] = [
  "party.ledger.customer.view",
  "party.ledger.vendor.view",
  "party.ledger.view",
];

const PARTIES_PAGE_CAPS: readonly PermissionKey[] = [
  ...PARTY_MASTER_CAPS,
  "party.ledger.customer.view",
  "party.ledger.view",
];

const VENDORS_PAGE_CAPS: readonly PermissionKey[] = [
  ...PARTY_MASTER_CAPS,
  "party.ledger.vendor.view",
  "party.ledger.view",
];

const PARTY_LEDGER_CUSTOMER_SCREEN: readonly PermissionKey[] = [
  "party.ledger.customer.view",
  "party.ledger.view",
  "party.view",
];

const PARTY_LEDGER_VENDOR_SCREEN: readonly PermissionKey[] = [
  "party.ledger.vendor.view",
  "party.ledger.view",
  "party.view",
];

/**
 * Everything the invoice UI typically calls besides `invoice.*`: full party surface,
 * item search/stock/category, quick item create/update, business context for numbering/PDF,
 * and credit-note flows launched from an invoice. Reports and the GST summary have their own pages.
 */
const INVOICE_PAGE_SUPPORT: readonly PermissionKey[] = [
  ...PARTY_MASTER_CAPS,
  ...PARTY_LEDGER_TRIPLE,
  "item.view",
  "item.stock.view",
  "item.category.view",
  "item.create",
  "item.update",
  "business.profile.view",
  "business.settings.view",
  "credit_note.view",
  "credit_note.create",
  "credit_note.update",
];

/** Catalog master: items, units, categories (not stock movements). */
const ITEM_CATALOG_CAPS: readonly PermissionKey[] = [
  "item.create",
  "item.view",
  "item.update",
  "item.delete",
  "item.unit.manage",
  "item.category.create",
  "item.category.view",
  "item.category.update",
  "item.category.delete",
];

const STOCK_CAPS: readonly PermissionKey[] = [
  "item.stock.view",
  "item.stock.summary.view",
  "item.stock.ledger.view",
  "item.stock.manage",
  "item.adjust_stock",
  "item.view",
];

const STOCK_OVERVIEW_CAPS: readonly PermissionKey[] = [
  "item.stock.summary.view",
  "item.stock.view",
  "item.view",
];

const STOCK_LEDGER_SCREEN_CAPS: readonly PermissionKey[] = [
  "item.stock.ledger.view",
  "item.stock.view",
  "item.view",
];

const REPORTS_VIEW: readonly PermissionKey[] = ["reports.view"];

const INVOICE_LANE_CAPS: readonly PermissionKey[] = [...INVOICE_CAPS, ...INVOICE_PAGE_SUPPORT];

/** Receipt UI: party + sale invoice pickers, balances, org context (beyond `receipt.*` routes). */
const RECEIPTS_PAGE_EMBEDDED: readonly PermissionKey[] = [
  "party.view",
  "party.create",
  "party.update",
  ...PARTY_LEDGER_TRIPLE,
  "invoice.view",
  "business.profile.view",
  "business.settings.view",
];

/** Credit note UI: source invoice + party context for lists and allocation flows. */
const CREDIT_NOTES_PAGE_EMBEDDED: readonly PermissionKey[] = [
  "invoice.view",
  "party.view",
  "business.profile.view",
  "business.settings.view",
];

/** Outbound payment UI: parties, bills/invoices to link, ledger context. */
const PAYMENTS_OUTBOUND_PAGE_EMBEDDED: readonly PermissionKey[] = [
  "party.view",
  "party.create",
  "party.update",
  ...PARTY_LEDGER_TRIPLE,
  "invoice.view",
  "business.profile.view",
  "business.settings.view",
];

/**
 * Maps each frontend page to capabilities while that page is enabled.
 * Each `page.reports.*` register row expands to `[reports.view]` only (same as `P.reports.view` → `reports.view`).
 * Route middleware still uses `reports.view` for report APIs; page keys gate the UI (`route-permissions.ts`).
 */
export const PAGE_TO_CAPABILITIES: { readonly [K in PagePermissionKey]: readonly PermissionKey[] } =
  {
    "page.dashboard": ["business.dashboard.view", "alerts.view", "alerts.manage"],
    "page.items": [...ITEM_CATALOG_CAPS],
    "page.stock": [...STOCK_CAPS],
    "page.stock.overview": [...STOCK_OVERVIEW_CAPS],
    "page.stock.ledger": [...STOCK_LEDGER_SCREEN_CAPS],
    "page.parties": [...PARTIES_PAGE_CAPS],
    "page.parties.ledger": [...PARTY_LEDGER_CUSTOMER_SCREEN],
    "page.vendors": [...VENDORS_PAGE_CAPS],
    "page.vendors.ledger": [...PARTY_LEDGER_VENDOR_SCREEN],
    "page.invoices.sales": [...INVOICE_LANE_CAPS],
    "page.invoices.purchases": [...INVOICE_LANE_CAPS],
    "page.invoices.sales_return": [...INVOICE_LANE_CAPS],
    "page.invoices.purchase_return": [...INVOICE_LANE_CAPS],
    "page.receipts": [
      "receipt.create",
      "receipt.view",
      "receipt.update_allocations",
      "receipt.pdf",
      ...RECEIPTS_PAGE_EMBEDDED,
    ],
    "page.credit_notes": [
      "credit_note.create",
      "credit_note.view",
      "credit_note.update",
      "credit_note.delete",
      ...CREDIT_NOTES_PAGE_EMBEDDED,
    ],
    "page.payments_outbound": [
      "payment.outbound.create",
      "payment.outbound.view",
      "payment.outbound.pdf",
      ...PAYMENTS_OUTBOUND_PAGE_EMBEDDED,
    ],
    "page.reports": [...REPORTS_VIEW],
    "page.reports.sales_register": [...REPORTS_VIEW],
    "page.reports.purchase_register": [...REPORTS_VIEW],
    "page.reports.receipt_register": [...REPORTS_VIEW],
    "page.reports.debt_register": [...REPORTS_VIEW],
    "page.reports.item_register": [...REPORTS_VIEW],
    "page.reports.payables_register": [...REPORTS_VIEW],
    "page.profile": [
      "business.profile.view",
      "business.profile.update",
      "business.business_types.view",
      "business.business_types.manage",
      "business.industry_types.view",
      "business.industry_types.manage",
    ],
    "page.settings": [
      "business.settings.view",
      "business.settings.update",
      "business.business_types.view",
      "business.business_types.manage",
      "business.industry_types.view",
      "business.industry_types.manage",
    ],
    "page.team": ["business.team.view", "business.team.invite", "business.team.manage"],
    "page.role_groups": ["business.role_groups.view"],
    "page.role_groups_manage": ["business.role_groups.view", "business.role_groups.manage"],
    "page.tax": ["tax.view"],
    "page.audit_logs": ["audit.view"],
  };

/** Expand role-group rows (canonical `page.*` only) into capabilities for `req.permissionKeys`. */
export function expandRoleGroupStoredKeysToCapabilities(rawKeys: readonly string[]): Set<string> {
  const pages = new Set<string>();
  collectRoleGroupStoredPageKeys(rawKeys, pages);
  applyImpliedPageKeysToSet(pages);

  const out = new Set<string>();
  for (const p of pages) {
    if (!isPagePermissionKey(p)) continue;
    for (const c of PAGE_TO_CAPABILITIES[p]) {
      out.add(c);
    }
  }
  return out;
}

export function pagesForCurrentUser(
  role: "OWNER" | "STAFF" | "ADMIN",
  storedKeys: readonly string[] | undefined
): PagePermissionKey[] {
  if (role === "OWNER" || role === "ADMIN") {
    return [...ALL_PAGE_PERMISSION_KEYS];
  }
  return buildEffectivePageKeys("STAFF", storedKeys ?? []);
}

/** Default team role for new businesses (page keys). */
export const DEFAULT_STAFF_PAGE_KEYS: readonly PagePermissionKey[] = [
  "page.dashboard",
  "page.items",
  "page.stock",
  "page.parties",
  "page.vendors",
  "page.invoices.sales",
  "page.invoices.purchases",
  "page.invoices.sales_return",
  "page.invoices.purchase_return",
  "page.receipts",
  "page.credit_notes",
  "page.payments_outbound",
  "page.reports",
  "page.tax",
  "page.profile",
];

export function assertEveryCapabilityIsCoveredBySomePage(): void {
  const covered = new Set<string>();
  for (const caps of Object.values(PAGE_TO_CAPABILITIES)) {
    for (const c of caps) covered.add(c);
  }
  const missing = ALL_PERMISSION_KEYS.filter((k) => !covered.has(k));
  if (missing.length > 0) {
    throw new Error(`PAGE_TO_CAPABILITIES missing: ${missing.join(", ")}`);
  }
}

export type PermissionCatalogNode =
  | {
      type: "folder";
      id: string;
      label: string;
      children: PermissionCatalogNode[];
    }
  | {
      type: "permission";
      key: PagePermissionKey;
      label: string;
      description: string;
    };

/** Nested catalog for role-group UI (one toggle per frontend page). */
export const PERMISSION_CATALOG: PermissionCatalogNode[] = [
  {
    type: "folder",
    id: "overview",
    label: "Overview",
    children: [
      {
        type: "permission",
        key: "page.dashboard",
        label: "Dashboard",
        description: "Home dashboard, KPIs, and alerts.",
      },
    ],
  },
  {
    type: "folder",
    id: "catalog",
    label: "Catalog & stock",
    children: [
      {
        type: "permission",
        key: "page.items",
        label: "Items",
        description: "Item master, units, and categories.",
      },
      {
        type: "folder",
        id: "stock_sub",
        label: "Stock",
        children: [
          {
            type: "permission",
            key: "page.stock",
            label: "Stock (full)",
            description:
              "Stock entries, overview, per-item ledger, and adjustments. Implies overview + ledger pages for navigation.",
          },
          {
            type: "permission",
            key: "page.stock.overview",
            label: "Stock overview (summary cards)",
            description: "Summary cards and stock list (`item.stock.summary.view` + stock read).",
          },
          {
            type: "permission",
            key: "page.stock.ledger",
            label: "Stock ledger (per-item movements)",
            description: "Per-item movements and stock-entry reads for one item.",
          },
        ],
      },
    ],
  },
  {
    type: "folder",
    id: "people",
    label: "Parties",
    children: [
      {
        type: "permission",
        key: "page.parties",
        label: "Customers",
        description: "Customer party master (create/update, statements, advances).",
      },
      {
        type: "permission",
        key: "page.parties.ledger",
        label: "Customer account ledger",
        description: "Customer-side ledger and balance APIs.",
      },
      {
        type: "permission",
        key: "page.vendors",
        label: "Vendors",
        description: "Vendor party master (same APIs; supplier-focused access).",
      },
      {
        type: "permission",
        key: "page.vendors.ledger",
        label: "Vendor account ledger",
        description: "Vendor-side ledger and balance APIs.",
      },
    ],
  },
  {
    type: "folder",
    id: "sales_ops",
    label: "Sales & money",
    children: [
      {
        type: "permission",
        key: "page.invoices.sales",
        label: "Sales invoice",
        description:
          "Sale invoices (`/invoices/sales`). Same supporting APIs as other invoice lanes.",
      },
      {
        type: "permission",
        key: "page.invoices.purchases",
        label: "Purchase invoice",
        description: "Purchase invoices (`/invoices/purchases`).",
      },
      {
        type: "permission",
        key: "page.invoices.sales_return",
        label: "Sales return",
        description: "Sales returns (`/invoices/sales-return`).",
      },
      {
        type: "permission",
        key: "page.invoices.purchase_return",
        label: "Purchase return",
        description: "Purchase returns (`/invoices/purchase-return`).",
      },
      {
        type: "permission",
        key: "page.receipts",
        label: "Receipts",
        description:
          "Receipts plus party/invoice lookups and org reads used on that screen (allocations, open invoices).",
      },
      {
        type: "permission",
        key: "page.credit_notes",
        label: "Credit notes",
        description:
          "Credit notes plus viewing source invoices/parties and org reads for that flow.",
      },
      {
        type: "permission",
        key: "page.payments_outbound",
        label: "Payments",
        description: "Outbound payments plus party and invoice link context used on that screen.",
      },
    ],
  },
  {
    type: "folder",
    id: "reporting",
    label: "Reporting",
    children: [
      {
        type: "permission",
        key: "page.reports",
        label: "Reports dashboard",
        description:
          "Report hub; with `reports.view` covers generic `/reports` routes (payout, credit-note, aging, etc.).",
      },
      {
        type: "permission",
        key: "page.reports.sales_register",
        label: "Sales register",
        description:
          "Sales register (`/reports/invoice-register` with sales types on the client). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.reports.purchase_register",
        label: "Purchase register",
        description: "Purchase register (`/reports/purchase-register`). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.reports.receipt_register",
        label: "Receipt register",
        description: "Receipt register (`/reports/receipt-register`). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.reports.debt_register",
        label: "Debt register",
        description: "Debt register (`/reports/debt-register`). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.reports.item_register",
        label: "Item register",
        description:
          "Item register (`/reports/item-register`). Implies `page.stock.overview` for nav (see `PAGE_IMPLIES_PAGE_KEYS`). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.reports.payables_register",
        label: "Payables register",
        description: "Payables register (`/reports/payables-register`). Grants `reports.view`.",
      },
      {
        type: "permission",
        key: "page.tax",
        label: "Tax / GST",
        description: "GST and tax summaries.",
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
        key: "page.profile",
        label: "Profile",
        description: "Organization profile and branding fields.",
      },
      {
        type: "permission",
        key: "page.team",
        label: "Team members",
        description: "Invite and manage organization members.",
      },
      {
        type: "permission",
        key: "page.role_groups",
        label: "Role groups (view)",
        description: "View role groups and catalog.",
      },
      {
        type: "permission",
        key: "page.role_groups_manage",
        label: "Role groups (create & edit)",
        description: "Create and edit role groups and permissions.",
      },
      {
        type: "permission",
        key: "page.audit_logs",
        label: "Audit logs",
        description: "View organization audit history.",
      },
    ],
  },
];
