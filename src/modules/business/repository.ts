import { eq, and, sql, desc, gte, lte, inArray, isNotNull, isNull } from "drizzle-orm";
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
  parties,
  invoiceItems,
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
    | typeof payments.paid_at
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

type DashboardPeriod =
  | { kind: "monthly"; tz: DashboardTz }
  | { kind: "overall" }
  | { kind: "range"; start: Date; end: Date };

function finalSalesInPeriod(businessId: number, period: DashboardPeriod) {
  return and(
    eq(invoices.business_id, businessId),
    eq(invoices.status, INVOICE_STATUS_FINAL),
    eq(invoices.is_deleted, false),
    inArray(invoices.invoice_type, [INVOICE_TYPE_SALE_INVOICE, INVOICE_TYPE_SALE_RETURN]),
    period.kind === "monthly" ? zonedMonthMatch(invoices.invoice_date, period.tz) : undefined,
    period.kind === "range"
      ? and(
          gte(invoices.invoice_date, startOfDay(period.start)),
          lte(invoices.invoice_date, endOfDay(period.end))
        )
      : undefined
  );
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

  /** GST inside the period's net sales: collected for the government, so not the shop's income. */
  async getNetSalesTax(businessId: number, period: DashboardPeriod): Promise<string> {
    const rows = await db
      .select({
        net: sql<string>`COALESCE(SUM(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -1 ELSE 1 END
          * CAST(${invoices.total_tax} AS numeric)
        ), 0)::text`,
      })
      .from(invoices)
      .where(finalSalesInPeriod(businessId, period));
    return rows[0]?.net ?? "0";
  }

  /**
   * What the goods sold in the period cost the shop, less goods that came back. Each sale line knows
   * its batch: a batch from a purchase bill costs what the bill charged after its discounts, one
   * added by hand costs its purchase price. A batch without a price counts as zero.
   */
  async getCostOfGoodsSold(
    businessId: number,
    period: DashboardPeriod,
    opts: { includeGst: boolean }
  ): Promise<string> {
    const tax = opts.includeGst
      ? sql`+ COALESCE(pl.cgst_amount, 0) + COALESCE(pl.sgst_amount, 0) + COALESCE(pl.igst_amount, 0)`
      : sql``;
    const rows = await db
      .select({
        cost: sql<string>`COALESCE(SUM(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -1 ELSE 1 END
          * ${invoiceItems.quantity}
          * COALESCE(
            (
              SELECT (pl.line_total * COALESCE(
                  bill.sub_total / NULLIF((
                    SELECT SUM(bl.line_total) FROM invoice_items bl WHERE bl.invoice_id = bill.id
                  ), 0), 1) ${tax}
                ) / NULLIF(pl.quantity, 0)
              FROM invoice_items pl
              JOIN invoices bill ON bill.id = pl.invoice_id
              WHERE pl.stock_entry_id = ${stockEntries.id}
                AND bill.invoice_type = ${INVOICE_TYPE_PURCHASE_INVOICE}
                AND bill.status = ${INVOICE_STATUS_FINAL}
              LIMIT 1
            ),
            ${stockEntries.purchase_price},
            0
          )
        ), 0)::decimal(15,2)::text`,
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoiceItems.invoice_id, invoices.id))
      .innerJoin(stockEntries, eq(invoiceItems.stock_entry_id, stockEntries.id))
      .where(finalSalesInPeriod(businessId, period));
    return rows[0]?.cost ?? "0";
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
          isNull(payments.cancelled_at),
          zonedMonthMatchTs(payments.paid_at, tz)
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
          isNull(payments.cancelled_at),
          gte(payments.paid_at, start),
          lte(payments.paid_at, end)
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
        .where(and(eq(receipts.business_id, businessId), isNull(receipts.cancelled_at))),
      db
        .select({
          t: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
        })
        .from(payments)
        .where(
          and(
            eq(payments.business_id, businessId),
            isNotNull(payments.payment_category),
            isNull(payments.cancelled_at)
          )
        ),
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

  /** All-time sum of EXPENSE outbound payments. */
  async getExpenseOutboundAllTime(businessId: number): Promise<string> {
    const rows = await db
      .select({
        sum: sql<string>`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)::text`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.business_id, businessId),
          eq(payments.payment_category, "EXPENSE"),
          isNull(payments.cancelled_at)
        )
      );
    return rows[0]?.sum ?? "0";
  }
}

export const businessRepository = new BusinessRepository();
