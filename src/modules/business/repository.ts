import { eq, and, sql, desc, gte, lte, inArray, isNotNull } from "drizzle-orm";
import {
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPES_SALES_DASHBOARD,
  INVOICE_TYPES_PURCHASE_DASHBOARD,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import {
  businesses,
  businessUsers,
  roleGroups,
  users,
  invoices,
  creditNotes,
  creditNoteAllocations,
  items,
  parties,
  invoiceItems,
  partyLedgerEntries,
  businessTransactions,
  payments,
  receipts,
  stockEntries,
} from "../../db/schema/index.js";
import { BaseRepository } from "../../utils/base-repository.js";

const DASHBOARD_DEAD_STOCK_DAYS = 90;
const DASHBOARD_FAST_MOVING_DAYS = 30;
const DASHBOARD_FAST_MOVING_MIN_UNITS = 5;

type DashboardTz = "UTC" | "Asia/Kolkata";

function zonedMonthMatch(invoiceDateCol: typeof invoices.invoice_date, tz: DashboardTz) {
  return tz === "UTC"
    ? sql`to_char((${invoiceDateCol})::date, 'YYYY-MM') = to_char((now() AT TIME ZONE 'UTC')::date, 'YYYY-MM')`
    : sql`to_char((${invoiceDateCol})::date, 'YYYY-MM') = to_char((timezone('Asia/Kolkata', now()))::date, 'YYYY-MM')`;
}

function zonedDayMatchInvoiceDate(col: typeof invoices.invoice_date, tz: DashboardTz) {
  return tz === "UTC"
    ? sql`(${col})::date = (now() AT TIME ZONE 'UTC')::date`
    : sql`(${col})::date = (timezone('Asia/Kolkata', now()))::date`;
}

function zonedMonthMatchTs(
  col:
    | typeof creditNotes.updated_at
    | typeof payments.created_at
    | typeof invoices.created_at
    | typeof creditNoteAllocations.created_at,
  tz: DashboardTz
) {
  return tz === "UTC"
    ? sql`to_char((${col})::timestamp, 'YYYY-MM') = to_char((now() AT TIME ZONE 'UTC')::timestamp, 'YYYY-MM')`
    : sql`to_char(timezone('Asia/Kolkata', ${col}::timestamp), 'YYYY-MM') = to_char(timezone('Asia/Kolkata', now()), 'YYYY-MM')`;
}

// For PostgreSQL `date` columns (no time component) — compare month against the business timezone anchor.
function zonedMonthMatchDateCol(col: typeof stockEntries.purchase_date, tz: DashboardTz) {
  return tz === "UTC"
    ? sql`to_char(${col}, 'YYYY-MM') = to_char((now() AT TIME ZONE 'UTC')::date, 'YYYY-MM')`
    : sql`to_char(${col}, 'YYYY-MM') = to_char((timezone('Asia/Kolkata', now()))::date, 'YYYY-MM')`;
}

function zonedAnchorDate(tz: DashboardTz) {
  return tz === "UTC"
    ? sql`(now() AT TIME ZONE 'UTC')::date`
    : sql`(timezone('Asia/Kolkata', now()))::date`;
}

function readExecuteRows<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: T[] }).rows;
  return Array.isArray(rows) ? rows : [];
}

/** Same calendar boundaries as reporting registers (`invoice_date` comparisons). */
function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export class BusinessRepository extends BaseRepository<typeof businesses> {
  constructor() {
    super(db, businesses, businesses.id);
  }

  private businessUserSelectShape() {
    return {
      id: businessUsers.id,
      businessId: businessUsers.business_id,
      userId: businessUsers.user_id,
      role: businessUsers.role,
      roleGroupId: businessUsers.role_group_id,
      roleGroupName: roleGroups.name,
      email: users.email,
      firstName: users.first_name,
      lastName: users.last_name,
      isActive: businessUsers.is_active,
      createdAt: businessUsers.created_at,
    };
  }

  async getBusinessUsers(businessId: number) {
    const result = await db
      .select(this.businessUserSelectShape())
      .from(businessUsers)
      .innerJoin(users, eq(businessUsers.user_id, users.id))
      .leftJoin(roleGroups, eq(businessUsers.role_group_id, roleGroups.id))
      .where(eq(businessUsers.business_id, businessId));

    return result;
  }

  async getBusinessUserMembershipById(businessId: number, membershipId: number) {
    const result = await db
      .select(this.businessUserSelectShape())
      .from(businessUsers)
      .innerJoin(users, eq(businessUsers.user_id, users.id))
      .leftJoin(roleGroups, eq(businessUsers.role_group_id, roleGroups.id))
      .where(and(eq(businessUsers.business_id, businessId), eq(businessUsers.id, membershipId)))
      .limit(1);

    return result[0] ?? null;
  }

  /** Current user's row in this business (e.g. `/auth/me` role group display). */
  async getBusinessUserMembershipByUserId(businessId: number, userId: number) {
    const result = await db
      .select(this.businessUserSelectShape())
      .from(businessUsers)
      .innerJoin(users, eq(businessUsers.user_id, users.id))
      .leftJoin(roleGroups, eq(businessUsers.role_group_id, roleGroups.id))
      .where(and(eq(businessUsers.business_id, businessId), eq(businessUsers.user_id, userId)))
      .limit(1);

    return result[0] ?? null;
  }

  async setBusinessUserMembershipActive(
    businessId: number,
    membershipId: number,
    isActive: boolean
  ) {
    await db
      .update(businessUsers)
      .set({ is_active: isActive, updated_at: new Date() })
      .where(and(eq(businessUsers.business_id, businessId), eq(businessUsers.id, membershipId)));
  }

  async setBusinessUserRoleGroup(
    businessId: number,
    membershipId: number,
    roleGroupId: number | null
  ) {
    await db
      .update(businessUsers)
      .set({ role_group_id: roleGroupId, updated_at: new Date() })
      .where(and(eq(businessUsers.business_id, businessId), eq(businessUsers.id, membershipId)));
  }

  /** Owner email and business name for notifications (e.g. low stock alert). */
  async getOwnerEmailAndBusinessName(businessId: number): Promise<{
    ownerEmail: string;
    businessName: string;
  } | null> {
    const rows = await db
      .select({
        ownerEmail: users.email,
        businessName: businesses.name,
      })
      .from(businesses)
      .innerJoin(users, eq(businesses.owner_id, users.id))
      .where(eq(businesses.id, businessId))
      .limit(1);
    const row = rows[0];
    return row ? { ownerEmail: row.ownerEmail, businessName: row.businessName } : null;
  }

  async getBusinessMetrics(businessId: number) {
    const invoiceMetrics = await db
      .select({
        totalInvoices: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
        totalPaid: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.paid_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.paid_amount} AS numeric)
            ELSE 0
          END
        )`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      );

    const itemMetrics = await db
      .select({
        totalItems: sql<number>`COUNT(DISTINCT ${items.id})`,
      })
      .from(items)
      .where(and(eq(items.business_id, businessId), eq(items.is_active, true)));

    const partyMetrics = await db
      .select({
        totalParties: sql<number>`COUNT(DISTINCT ${parties.id})`,
      })
      .from(parties)
      .where(and(eq(parties.business_id, businessId), eq(parties.is_active, true)));

    return {
      invoices: invoiceMetrics[0],
      items: itemMetrics[0],
      parties: partyMetrics[0],
    };
  }

  async getLedgerBalanceAggregates(businessId: number) {
    const result = await db.execute(sql`
      WITH latest AS (
        SELECT DISTINCT ON (party_id)
          party_id,
          running_balance
        FROM party_ledger_entries
        WHERE business_id = ${businessId}
        ORDER BY party_id, created_at DESC, id DESC
      )
      SELECT
        COALESCE(SUM(CASE WHEN running_balance > 0 THEN running_balance ELSE 0 END), 0) AS receivables,
        COALESCE(SUM(CASE WHEN running_balance < 0 THEN -running_balance ELSE 0 END), 0) AS advances,
        COALESCE(SUM(running_balance), 0) AS net
      FROM latest;
    `);

    type SqlRow = { receivables: unknown; advances: unknown; net: unknown };
    const hasRows = (v: unknown): v is { rows: SqlRow[] } =>
      !!v && typeof v === "object" && "rows" in v && Array.isArray((v as { rows: unknown }).rows);

    const asArray = (v: unknown): SqlRow[] => (Array.isArray(v) ? (v as SqlRow[]) : []);

    const row: SqlRow | undefined = (hasRows(result) ? result.rows : asArray(result))[0];
    return {
      totalReceivables: row?.receivables?.toString?.() ?? "0",
      totalAdvanceBalance: row?.advances?.toString?.() ?? "0",
      netOutstanding: row?.net?.toString?.() ?? "0",
    };
  }

  /** Sum of PAYMENT ledger credits (receipts, invoice payments, party advance). */
  async getTotalPaidFromLedger(businessId: number) {
    const result = await db
      .select({
        totalPaid: sql<string>`COALESCE(SUM(CAST(${partyLedgerEntries.credit_amount} AS numeric)), 0)`,
      })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.entry_type, "PAYMENT")
        )
      );

    return result[0]?.totalPaid ?? "0";
  }

  async getNetRevenueTotals(businessId: number) {
    const [inv, cn] = await Promise.all([
      db
        .select({
          totalInvoices: sql<number>`COUNT(DISTINCT ${invoices.id})`,
          invoiced: sql<string>`COALESCE(SUM(
            CASE
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
              ELSE 0
            END
          ), 0)`,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.business_id, businessId),
            eq(invoices.status, INVOICE_STATUS_FINAL),
            eq(invoices.is_deleted, false),
            inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
          )
        ),
      db
        .select({
          credited: sql<string>`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)`,
        })
        .from(creditNotes)
        .where(
          and(
            eq(creditNotes.business_id, businessId),
            eq(creditNotes.status, INVOICE_STATUS_FINAL),
            eq(creditNotes.is_deleted, false)
          )
        ),
    ]);

    return {
      totalInvoices: inv[0]?.totalInvoices ?? 0,
      totalInvoiced: inv[0]?.invoiced ?? "0",
      totalCredited: cn[0]?.credited ?? "0",
    };
  }

  async getCreditNotesByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);

    const credited = await db
      .select({
        month: sql<string>`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`,
        credited: sql<string>`SUM(CAST(${creditNotes.amount} AS numeric))`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNotes.updated_at, monthsAgo)
        )
      )
      .groupBy(sql`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`);

    return credited;
  }

  async getRevenueByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);

    const revenue = await db
      .select({
        month: sql<string>`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`,
        revenue: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        )`,
        invoiceCount: sql<number>`COUNT(DISTINCT ${invoices.id})`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD),
          gte(invoices.invoice_date, monthsAgo)
        )
      )
      .groupBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`);

    return revenue;
  }

  async getRevenueByMonthInDateRange(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    const revenue = await db
      .select({
        month: sql<string>`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`,
        revenue: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        )`,
        invoiceCount: sql<number>`COUNT(DISTINCT ${invoices.id})`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      )
      .groupBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`);

    return revenue;
  }

  async getCreditNotesByMonthInDateRange(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    const credited = await db
      .select({
        month: sql<string>`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`,
        credited: sql<string>`SUM(CAST(${creditNotes.amount} AS numeric))`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNotes.updated_at, start),
          lte(creditNotes.updated_at, end)
        )
      )
      .groupBy(sql`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${creditNotes.updated_at}, 'YYYY-MM')`);

    return credited;
  }

  async getPurchaseByMonthInDateRange(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    const purchase = await db
      .select({
        month: sql<string>`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`,
        purchase: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        )`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD]),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      )
      .groupBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`);

    return purchase;
  }

  /** ADD_STOCK cost by calendar month (`purchase_date`), trailing window (dashboard chart purchase bars). */
  async getStockEntryCostByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);
    const cutoffYmd = monthsAgo.toISOString().slice(0, 10);

    return db
      .select({
        month: sql<string>`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`,
        cost: sql<string>`COALESCE(SUM(
          COALESCE(CAST(${stockEntries.purchase_price} AS numeric), 0) * CAST(${stockEntries.quantity} AS numeric)
        ), 0)::text`,
      })
      .from(stockEntries)
      .where(
        and(
          eq(stockEntries.business_id, businessId),
          eq(stockEntries.is_active, true),
          eq(stockEntries.entry_source, "ADD_STOCK"),
          gte(stockEntries.purchase_date, cutoffYmd)
        )
      )
      .groupBy(sql`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`);
  }

  /** ADD_STOCK cost grouped by month within inclusive `purchase_date` range (YYYY-MM-DD). */
  async getStockEntryCostByMonthInDateRangeYmd(
    businessId: number,
    periodStartYmd: string,
    periodEndYmd: string
  ) {
    return db
      .select({
        month: sql<string>`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`,
        cost: sql<string>`COALESCE(SUM(
          COALESCE(CAST(${stockEntries.purchase_price} AS numeric), 0) * CAST(${stockEntries.quantity} AS numeric)
        ), 0)::text`,
      })
      .from(stockEntries)
      .where(
        and(
          eq(stockEntries.business_id, businessId),
          eq(stockEntries.is_active, true),
          eq(stockEntries.entry_source, "ADD_STOCK"),
          gte(stockEntries.purchase_date, periodStartYmd),
          lte(stockEntries.purchase_date, periodEndYmd)
        )
      )
      .groupBy(sql`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${stockEntries.purchase_date}, 'YYYY-MM')`);
  }

  /** Allocations grouped by calendar month (`created_at`), trailing window (chart). */
  async getCreditNoteAllocationsByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);

    return db
      .select({
        month: sql<string>`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`,
        allocated: sql<string>`SUM(CAST(${creditNoteAllocations.amount} AS numeric))`,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNoteAllocations.created_at, monthsAgo)
        )
      )
      .groupBy(sql`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`);
  }

  async getCreditNoteAllocationsByMonthInDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    return db
      .select({
        month: sql<string>`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`,
        allocated: sql<string>`SUM(CAST(${creditNoteAllocations.amount} AS numeric))`,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNoteAllocations.created_at, start),
          lte(creditNoteAllocations.created_at, end)
        )
      )
      .groupBy(sql`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${creditNoteAllocations.created_at}, 'YYYY-MM')`);
  }

  async getTopItems(businessId: number, limit: number = 5) {
    // `line_total` is before the invoice-level (promo / bill) discount; scale it to the invoice's net
    // taxable `sub_total` so item revenue adds up to what was actually billed.
    const lineRevenue = sql`ROUND((
      CAST(${invoiceItems.line_total} AS numeric) * CAST(${invoices.sub_total} AS numeric)
      / NULLIF((
        SELECT SUM(CAST(ii.line_total AS numeric)) FROM invoice_items ii WHERE ii.invoice_id = ${invoices.id}
      ), 0)
    ), 2)`;
    const topItems = await db
      .select({
        itemId: items.id,
        itemName: items.name,
        totalRevenue: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN ${lineRevenue}
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -${lineRevenue}
            ELSE 0
          END
        )`,
        totalQuantity: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoiceItems.quantity} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoiceItems.quantity} AS numeric)
            ELSE 0
          END
        )`,
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoiceItems.invoice_id, invoices.id))
      .innerJoin(items, eq(invoiceItems.item_id, items.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      )
      .groupBy(items.id, items.name)
      .orderBy(
        desc(
          sql`SUM(
            CASE
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN ${lineRevenue}
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -${lineRevenue}
              ELSE 0
            END
          )`
        )
      )
      .limit(limit);

    return topItems;
  }

  async getTopCustomers(businessId: number, limit: number = 5) {
    const topCustomers = await db
      .select({
        partyId: parties.id,
        partyName: parties.name,
        totalRevenue: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        )`,
        invoiceCount: sql<number>`COUNT(DISTINCT ${invoices.id})`,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      )
      .groupBy(parties.id, parties.name)
      .orderBy(
        desc(
          sql`SUM(
            CASE
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
              ELSE 0
            END
          )`
        )
      )
      .limit(limit);

    return topCustomers;
  }

  async getInvoiceStatusBreakdown(businessId: number) {
    const statusBreakdown = await db
      .select({
        status: invoices.status,
        count: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      )
      .groupBy(invoices.status);

    return statusBreakdown;
  }

  async getPaymentStatusBreakdown(businessId: number) {
    const paymentStatus = await db
      .select({
        status: sql<string>`CASE 
          WHEN ${invoices.paid_amount} >= ${invoices.total_amount} THEN 'PAID'
          WHEN ${invoices.paid_amount} > 0 THEN 'PARTIAL'
          ELSE 'UNPAID'
        END`,
        count: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
        totalPaid: sql<string>`SUM(CAST(${invoices.paid_amount} AS numeric))`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      ).groupBy(sql`CASE 
        WHEN ${invoices.paid_amount} >= ${invoices.total_amount} THEN 'PAID'
        WHEN ${invoices.paid_amount} > 0 THEN 'PARTIAL'
        ELSE 'UNPAID'
      END`);

    return paymentStatus;
  }

  async getRecentInvoices(businessId: number, limit: number = 10) {
    const recentInvoices = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoice_number,
        invoiceDate: invoices.invoice_date,
        partyName: parties.name,
        totalAmount: invoices.total_amount,
        paidAmount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, INVOICE_TYPES_SALES_DASHBOARD)
        )
      )
      .orderBy(desc(invoices.invoice_date))
      .limit(limit);

    return recentInvoices;
  }

  async getTotalPayablesAmount(businessId: number): Promise<string> {
    const result = await db.execute(sql`
      WITH latest AS (
        SELECT DISTINCT ON (party_id)
          party_id,
          running_balance
        FROM party_ledger_entries
        WHERE business_id = ${businessId}
        ORDER BY party_id, created_at DESC, id DESC
      )
      SELECT COALESCE(SUM(CASE WHEN l.running_balance < 0 THEN -l.running_balance ELSE 0 END), 0)::text AS total
      FROM latest l
      INNER JOIN parties p
        ON p.id = l.party_id
       AND p.business_id = ${businessId}
      WHERE p.type = 'SUPPLIER'
    `);
    type R = { total: unknown };
    const row = readExecuteRows<R>(result)[0];
    return row?.total?.toString?.() ?? "0";
  }

  async getTotalCustomerReceivablesAmount(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.debit_credit_indicator, "D"),
          eq(invoices.invoice_type, INVOICE_TYPE_SALE_INVOICE),
          sql`(CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)) > 0.005`
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getTopVendorsByPayable(businessId: number, limit: number) {
    const rows = await db.execute(sql`
      WITH latest AS (
        SELECT DISTINCT ON (party_id)
          party_id,
          running_balance
        FROM party_ledger_entries
        WHERE business_id = ${businessId}
        ORDER BY party_id, created_at DESC, id DESC
      )
      SELECT
        p.id AS party_id,
        p.name AS party_name,
        (-l.running_balance)::text AS total_payable
      FROM latest l
      INNER JOIN parties p ON p.id = l.party_id AND p.business_id = ${businessId}
      WHERE p.type = 'SUPPLIER'
        AND l.running_balance < 0
      ORDER BY (-l.running_balance) DESC
      LIMIT ${limit}
    `);
    type VRow = { party_id: unknown; party_name: unknown; total_payable: unknown };
    const list = readExecuteRows<VRow>(rows);
    const partyIds = list.map((r) => Number(r.party_id)).filter((id) => Number.isFinite(id));
    let docCounts = new Map<number, number>();
    if (partyIds.length > 0) {
      const counts = await db
        .select({
          partyId: invoices.party_id,
          cnt: sql<number>`COUNT(DISTINCT ${invoices.id})::int`,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.business_id, businessId),
            eq(invoices.is_deleted, false),
            eq(invoices.status, INVOICE_STATUS_FINAL),
            inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD]),
            inArray(invoices.party_id, partyIds)
          )
        )
        .groupBy(invoices.party_id);
      docCounts = new Map(counts.map((c) => [c.partyId, c.cnt]));
    }
    return list.map((r) => ({
      partyId: Number(r.party_id),
      partyName: String(r.party_name ?? ""),
      totalPayable: String(r.total_payable ?? "0"),
      documentCount: docCounts.get(Number(r.party_id)),
    }));
  }

  async getOverdueReceivablesAmount(businessId: number, tz: DashboardTz): Promise<string> {
    const anchor = zonedAnchorDate(tz);
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.debit_credit_indicator, "D"),
          eq(invoices.invoice_type, INVOICE_TYPE_SALE_INVOICE),
          sql`(CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)) > 0.005`,
          tz === "UTC"
            ? sql`COALESCE((${invoices.due_date})::date, (${invoices.invoice_date})::date) < ${anchor}`
            : sql`COALESCE(
                (${invoices.due_date})::date,
                (${invoices.invoice_date})::date
              ) < ${anchor}`
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getOverduePayablesAmount(businessId: number, tz: DashboardTz): Promise<string> {
    const anchor = zonedAnchorDate(tz);
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.debit_credit_indicator, "C"),
          eq(invoices.invoice_type, INVOICE_TYPE_PURCHASE_INVOICE),
          sql`(CAST(${invoices.total_amount} AS numeric) - CAST(COALESCE(${invoices.paid_amount}, 0) AS numeric)) > 0.005`,
          tz === "UTC"
            ? sql`COALESCE((${invoices.due_date})::date, (${invoices.invoice_date})::date) < ${anchor}`
            : sql`COALESCE(
                (${invoices.due_date})::date,
                (${invoices.invoice_date})::date
              ) < ${anchor}`
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getSalesNetForZonedDay(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_SALES_DASHBOARD]),
          zonedDayMatchInvoiceDate(invoices.invoice_date, tz)
        )
      );
    return rows[0]?.net ?? "0";
  }

  async getSalesNetForZonedMonth(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_SALES_DASHBOARD]),
          zonedMonthMatch(invoices.invoice_date, tz)
        )
      );
    return rows[0]?.net ?? "0";
  }

  async getCreditNotesTotalForZonedMonth(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)::text`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          zonedMonthMatchTs(creditNotes.updated_at, tz)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getPurchaseNetForZonedMonth(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD]),
          zonedMonthMatch(invoices.invoice_date, tz)
        )
      );
    return rows[0]?.net ?? "0";
  }

  async getExpenseOutboundTotalForZonedMonth(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.business_id, businessId),
          eq(payments.payment_category, "EXPENSE"),
          zonedMonthMatchTs(payments.created_at, tz)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /** Net sale amount for `invoice_date` in [start, end] (same day boundaries as invoice register). */
  async getSalesNetForDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ): Promise<string> {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_SALES_DASHBOARD]),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      );
    return rows[0]?.net ?? "0";
  }

  /** Credit notes in range by `updated_at` (matches monthly KPI logic). */
  async getCreditNotesTotalForDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ): Promise<string> {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)::text`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNotes.updated_at, start),
          lte(creditNotes.updated_at, end)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getPurchaseNetForDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ): Promise<string> {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD]),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      );
    return rows[0]?.net ?? "0";
  }

  async getExpenseOutboundTotalForDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ): Promise<string> {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.business_id, businessId),
          eq(payments.payment_category, "EXPENSE"),
          gte(payments.created_at, start),
          lte(payments.created_at, end)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /** ADD_STOCK cost with `purchase_date` in [periodStartYmd, periodEndYmd] (YYYY-MM-DD). */
  async getStockEntryCostForDateRange(
    businessId: number,
    periodStartYmd: string,
    periodEndYmd: string
  ): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          COALESCE(CAST(${stockEntries.purchase_price} AS numeric), 0) * CAST(${stockEntries.quantity} AS numeric)
        ), 0)::text`,
      })
      .from(stockEntries)
      .where(
        and(
          eq(stockEntries.business_id, businessId),
          eq(stockEntries.is_active, true),
          eq(stockEntries.entry_source, "ADD_STOCK"),
          gte(stockEntries.purchase_date, periodStartYmd),
          lte(stockEntries.purchase_date, periodEndYmd)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getCashAndBankBalanceProxy(businessId: number): Promise<string> {
    const [rec, pay] = await Promise.all([
      db
        .select({
          t: sql<string>`COALESCE(SUM(CAST(${receipts.total_amount} AS numeric)), 0)::text`,
        })
        .from(receipts)
        .where(eq(receipts.business_id, businessId)),
      db
        .select({
          t: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
        })
        .from(payments)
        .where(and(eq(payments.business_id, businessId), isNotNull(payments.payment_category))),
    ]);
    const a = Number(rec[0]?.t ?? 0);
    const b = Number(pay[0]?.t ?? 0);
    return String(a - b);
  }

  async getPurchaseByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);

    const purchase = await db
      .select({
        month: sql<string>`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`,
        purchase: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        )`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD]),
          gte(invoices.invoice_date, monthsAgo)
        )
      )
      .groupBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`);

    return purchase;
  }

  async getRecentLedgerActivityRows(businessId: number, limit: number, offset: number) {
    return db
      .select({
        id: businessTransactions.id,
        occurredAt: businessTransactions.created_at,
        kind: businessTransactions.kind,
        invoiceType: businessTransactions.invoice_type,
        paymentCategory: businessTransactions.payment_category,
        partyName: sql<string>`COALESCE(${parties.name}, ${businessTransactions.payee_name}, '')`,
        amount: businessTransactions.amount,
        paymentMethod: businessTransactions.payment_method,
      })
      .from(businessTransactions)
      .leftJoin(parties, eq(businessTransactions.party_id, parties.id))
      .where(eq(businessTransactions.business_id, businessId))
      .orderBy(desc(businessTransactions.created_at), desc(businessTransactions.id))
      .limit(limit)
      .offset(offset);
  }

  async getDashboardStockPulse(businessId: number): Promise<{
    lowStockCount: number;
    outOfStockCount: number;
    deadStockCount: number;
    fastMovingCount: number;
  }> {
    const result = await db.execute(sql`
      WITH item_qty AS (
        SELECT item_id,
          COALESCE(SUM(CAST(quantity AS numeric)), 0) AS on_hand
        FROM stock_ledger
        WHERE business_id = ${businessId}
        GROUP BY item_id
      ),
      items_stock AS (
        SELECT
          i.id AS item_id,
          i.min_stock_threshold,
          COALESCE(q.on_hand, 0) AS on_hand
        FROM items i
        LEFT JOIN item_qty q ON q.item_id = i.id
        WHERE i.business_id = ${businessId}
          AND i.is_active = true
          AND i.type = 'STOCK'
      ),
      last_sale AS (
        SELECT sl.item_id, MAX(sl.created_at) AS last_sale_at
        FROM stock_ledger sl
        WHERE sl.business_id = ${businessId}
          AND sl.movement_type = 'SALE'
        GROUP BY sl.item_id
      ),
      sale_30 AS (
        SELECT sl.item_id,
          COALESCE(SUM(-CAST(sl.quantity AS numeric)), 0) AS sold_qty
        FROM stock_ledger sl
        WHERE sl.business_id = ${businessId}
          AND sl.movement_type = 'SALE'
          AND sl.created_at >= NOW() - (${DASHBOARD_FAST_MOVING_DAYS}::int * interval '1 day')
        GROUP BY sl.item_id
      )
      SELECT
        COUNT(*) FILTER (
          WHERE s.on_hand > 0
            AND s.min_stock_threshold IS NOT NULL
            AND s.on_hand < CAST(s.min_stock_threshold AS numeric)
        )::int AS low_stock_count,
        COUNT(*) FILTER (WHERE s.on_hand <= 0)::int AS out_of_stock_count,
        COUNT(*) FILTER (
          WHERE s.on_hand > 0
            AND (ls.last_sale_at IS NULL OR ls.last_sale_at < NOW() - (${DASHBOARD_DEAD_STOCK_DAYS}::int * interval '1 day'))
        )::int AS dead_stock_count,
        COUNT(*) FILTER (
          WHERE COALESCE(s30.sold_qty, 0) >= ${DASHBOARD_FAST_MOVING_MIN_UNITS}
        )::int AS fast_moving_count
      FROM items_stock s
      LEFT JOIN last_sale ls ON ls.item_id = s.item_id
      LEFT JOIN sale_30 s30 ON s30.item_id = s.item_id
    `);
    type S = {
      low_stock_count: unknown;
      out_of_stock_count: unknown;
      dead_stock_count: unknown;
      fast_moving_count: unknown;
    };
    const row = readExecuteRows<S>(result)[0];
    return {
      lowStockCount: Number(row?.low_stock_count ?? 0),
      outOfStockCount: Number(row?.out_of_stock_count ?? 0),
      deadStockCount: Number(row?.dead_stock_count ?? 0),
      fastMovingCount: Number(row?.fast_moving_count ?? 0),
    };
  }

  /** Cost of manually added stock (ADD_STOCK entries, not from purchase invoices) for the current month. */
  async getStockEntryCostForZonedMonth(businessId: number, tz: DashboardTz): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          COALESCE(CAST(${stockEntries.purchase_price} AS numeric), 0) * CAST(${stockEntries.quantity} AS numeric)
        ), 0)::text`,
      })
      .from(stockEntries)
      .where(
        and(
          eq(stockEntries.business_id, businessId),
          eq(stockEntries.is_active, true),
          eq(stockEntries.entry_source, "ADD_STOCK"),
          zonedMonthMatchDateCol(stockEntries.purchase_date, tz)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /** Cost of manually added stock (ADD_STOCK entries) — all time. */
  async getStockEntryCostAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(
          COALESCE(CAST(${stockEntries.purchase_price} AS numeric), 0) * CAST(${stockEntries.quantity} AS numeric)
        ), 0)::text`,
      })
      .from(stockEntries)
      .where(
        and(
          eq(stockEntries.business_id, businessId),
          eq(stockEntries.is_active, true),
          eq(stockEntries.entry_source, "ADD_STOCK")
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /** All-time net purchase from invoices (PURCHASE_INVOICE − PURCHASE_RETURN), FINAL only. */
  async getPurchaseNetAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_PURCHASE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_PURCHASE_DASHBOARD])
        )
      );
    return rows[0]?.net ?? "0";
  }

  /** All-time net sales from invoices (SALE_INVOICE − SALE_RETURN), FINAL only. */
  async getSalesNetAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoices.total_amount} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoices.total_amount} AS numeric)
            ELSE 0
          END
        ), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [...INVOICE_TYPES_SALES_DASHBOARD])
        )
      );
    return rows[0]?.net ?? "0";
  }

  /** All-time sum of FINAL credit notes. */
  async getCreditNotesAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)::text`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /**
   * Sum of credit-note allocations (settlements applied to sale invoices).
   * Adds back against gross − CN so allocated credits are not double-counted as revenue reductions.
   */
  async getCreditNoteAllocationsSumAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNoteAllocations.amount} AS numeric)), 0)::text`,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getCreditNoteAllocationsSumForZonedMonth(
    businessId: number,
    tz: DashboardTz
  ): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNoteAllocations.amount} AS numeric)), 0)::text`,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          zonedMonthMatchTs(creditNoteAllocations.created_at, tz)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  async getCreditNoteAllocationsSumForDateRange(
    businessId: number,
    startDate: Date,
    endDate: Date
  ): Promise<string> {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${creditNoteAllocations.amount} AS numeric)), 0)::text`,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, INVOICE_STATUS_FINAL),
          eq(creditNotes.is_deleted, false),
          gte(creditNoteAllocations.created_at, start),
          lte(creditNoteAllocations.created_at, end)
        )
      );
    return rows[0]?.sum ?? "0";
  }

  /** All-time sum of EXPENSE outbound payments. */
  async getExpenseOutboundAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
      })
      .from(payments)
      .where(and(eq(payments.business_id, businessId), eq(payments.payment_category, "EXPENSE")));
    return rows[0]?.sum ?? "0";
  }
}

export const businessRepository = new BusinessRepository();
