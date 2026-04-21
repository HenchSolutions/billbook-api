import { eq, and, sql, desc, gte, inArray } from "drizzle-orm";
import {
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
  INVOICE_TYPES_SALES_DASHBOARD,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import {
  businesses,
  businessUsers,
  roleGroups,
  users,
  invoices,
  creditNotes,
  items,
  parties,
  invoiceItems,
  partyLedgerEntries,
} from "../../db/schema/index.js";
import { BaseRepository } from "../../utils/base-repository.js";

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

  /**
   * Ledger-derived party balance aggregates.
   * - totalReceivables: sum of positive party balances
   * - totalAdvanceBalance: sum of absolute value of negative party balances
   * - netOutstanding: receivables - advances (equivalently sum of balances)
   */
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

  /**
   * Sum of PAYMENT ledger credits that are linked to invoices.
   * Prevents double-counting and avoids relying on invoices.paid_amount.
   */
  /**
   * Sum of all PAYMENT ledger credits (per-invoice payments, receipts, and party advance).
   */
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

  /**
   * Net revenue: FINAL sales (SALE_INVOICE minus SALE_RETURN) minus FINAL credit notes.
   * SALE_RETURN reduces revenue (customer refund); other invoice types are excluded from revenue.
   */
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

  /**
   * Top items by net sales: SALE_INVOICE line totals minus SALE_RETURN (quantity and revenue).
   */
  async getTopItems(businessId: number, limit: number = 5) {
    const topItems = await db
      .select({
        itemId: items.id,
        itemName: items.name,
        totalRevenue: sql<string>`SUM(
          CASE
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoiceItems.line_total} AS numeric)
            WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoiceItems.line_total} AS numeric)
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
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_INVOICE} THEN CAST(${invoiceItems.line_total} AS numeric)
              WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN} THEN -CAST(${invoiceItems.line_total} AS numeric)
              ELSE 0
            END
          )`
        )
      )
      .limit(limit);

    return topItems;
  }

  /**
   * Top customers by net sales: SALE_INVOICE total minus SALE_RETURN per party.
   */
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
}

export const businessRepository = new BusinessRepository();
