import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "../../db/client.js";
import {
  auditLogs,
  businesses,
  categories,
  creditNotes,
  invoiceCommunications,
  invoices,
  items,
  parties,
  payments,
  stockEntries,
  units,
  users,
} from "../../db/schema/index.js";
import { getClientIpFromContext } from "../../utils/request-context.js";

type InvoiceCommunicationSelect = typeof invoiceCommunications.$inferSelect;

export type AuditLookupIds = {
  itemIds: number[];
  partyIds: number[];
  categoryIds: number[];
  stockEntryIds: number[];
  invoiceIds: number[];
  paymentIds: number[];
  creditNoteIds: number[];
  unitIds: number[];
  invoiceCommunicationIds: number[];
  userIds: number[];
};

export type AuditLookupRows = {
  itemRows: Array<{ id: number; name: string }>;
  partyRows: Array<{ id: number; name: string }>;
  categoryRows: Array<{ id: number; name: string }>;
  stockEntryRows: Array<{
    id: number;
    itemId: number;
    purchaseDate: string;
    supplierId: number | null;
  }>;
  invoiceRows: Array<{ id: number; invoiceNumber: string }>;
  paymentRows: Array<{
    id: number;
    partyId: number | null;
    amount: string;
    method: string;
  }>;
  creditNoteRows: Array<{ id: number; creditNoteNumber: string }>;
  unitRows: Array<{ id: number; label: string; value: string }>;
  invoiceCommunicationRows: Array<{
    id: number;
    invoiceId: number;
    channel: InvoiceCommunicationSelect["channel"];
    action: InvoiceCommunicationSelect["action"];
  }>;
  userRows: Array<{
    id: number;
    firstName: string | null;
    lastName: string | null;
    email: string;
  }>;
};

export class AuditRepository {
  async createAuditLog(data: {
    businessId: number;
    userId: number;
    action: string;
    resourceType: string;
    resourceId: number;
    details: Record<string, unknown> | null;
    actorRole?: string | null;
    ipAddress?: string | null;
    organizationCode?: string | null;
  }) {
    const ip = data.ipAddress ?? getClientIpFromContext();
    let orgCode = data.organizationCode ?? null;
    if (!orgCode && data.businessId) {
      const row = await db
        .select({ organization_code: businesses.organization_code })
        .from(businesses)
        .where(eq(businesses.id, data.businessId))
        .limit(1);
      orgCode = row[0]?.organization_code ?? null;
    }
    const result = await db
      .insert(auditLogs)
      .values({
        business_id: data.businessId,
        organization_code: orgCode,
        user_id: data.userId,
        actor_role: data.actorRole || null,
        action: data.action,
        resource_type: data.resourceType,
        resource_id: data.resourceId,
        changes: data.details ? JSON.stringify(data.details) : null,
        ip_address: ip ?? null,
      })
      .returning();
    return result[0];
  }

  /**
   * Returns paginated audit logs with total count for proper pagination.
   */
  async getAuditLogs(businessId: number, limit: number = 50, offset: number = 0) {
    const [logs, totalResult] = await Promise.all([
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.business_id, businessId))
        .orderBy(desc(auditLogs.created_at))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(auditLogs).where(eq(auditLogs.business_id, businessId)),
    ]);

    return { logs, total: totalResult[0]?.total ?? 0 };
  }

  async getAuditLogsByAction(
    businessId: number,
    action: string,
    limit: number = 50,
    offset: number = 0
  ) {
    const whereClause = and(eq(auditLogs.business_id, businessId), eq(auditLogs.action, action));
    const [logs, totalResult] = await Promise.all([
      db
        .select()
        .from(auditLogs)
        .where(whereClause)
        .orderBy(desc(auditLogs.created_at))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(auditLogs).where(whereClause),
    ]);

    return { logs, total: totalResult[0]?.total ?? 0 };
  }

  async getAuditLogsByResource(businessId: number, resourceType: string, resourceId: number) {
    return db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.business_id, businessId),
          eq(auditLogs.resource_type, resourceType),
          eq(auditLogs.resource_id, resourceId)
        )
      )
      .orderBy(desc(auditLogs.created_at));
  }

  async getAuditLookupRows(businessId: number, ids: AuditLookupIds): Promise<AuditLookupRows> {
    const [
      itemRows,
      partyRows,
      categoryRows,
      stockEntryRows,
      invoiceRows,
      paymentRows,
      creditNoteRows,
      unitRows,
      invoiceCommunicationRows,
      userRows,
    ] = await Promise.all([
      ids.itemIds.length
        ? db
            .select({ id: items.id, name: items.name })
            .from(items)
            .where(and(eq(items.business_id, businessId), inArray(items.id, ids.itemIds)))
        : Promise.resolve([]),
      ids.partyIds.length
        ? db
            .select({ id: parties.id, name: parties.name })
            .from(parties)
            .where(and(eq(parties.business_id, businessId), inArray(parties.id, ids.partyIds)))
        : Promise.resolve([]),
      ids.categoryIds.length
        ? db
            .select({ id: categories.id, name: categories.name })
            .from(categories)
            .where(
              and(eq(categories.business_id, businessId), inArray(categories.id, ids.categoryIds))
            )
        : Promise.resolve([]),
      ids.stockEntryIds.length
        ? db
            .select({
              id: stockEntries.id,
              itemId: stockEntries.item_id,
              purchaseDate: stockEntries.purchase_date,
              supplierId: stockEntries.supplier_id,
            })
            .from(stockEntries)
            .where(
              and(
                eq(stockEntries.business_id, businessId),
                inArray(stockEntries.id, ids.stockEntryIds)
              )
            )
        : Promise.resolve([]),
      ids.invoiceIds.length
        ? db
            .select({ id: invoices.id, invoiceNumber: invoices.invoice_number })
            .from(invoices)
            .where(and(eq(invoices.business_id, businessId), inArray(invoices.id, ids.invoiceIds)))
        : Promise.resolve([]),
      ids.paymentIds.length
        ? db
            .select({
              id: payments.id,
              partyId: payments.party_id,
              amount: payments.amount,
              method: payments.payment_method,
            })
            .from(payments)
            .where(and(eq(payments.business_id, businessId), inArray(payments.id, ids.paymentIds)))
        : Promise.resolve([]),
      ids.creditNoteIds.length
        ? db
            .select({ id: creditNotes.id, creditNoteNumber: creditNotes.credit_note_number })
            .from(creditNotes)
            .where(
              and(
                eq(creditNotes.business_id, businessId),
                inArray(creditNotes.id, ids.creditNoteIds)
              )
            )
        : Promise.resolve([]),
      ids.unitIds.length
        ? db
            .select({ id: units.id, label: units.label, value: units.value })
            .from(units)
            .where(
              and(
                inArray(units.id, ids.unitIds),
                or(eq(units.business_id, businessId), isNull(units.business_id))
              )
            )
        : Promise.resolve([]),
      ids.invoiceCommunicationIds.length
        ? db
            .select({
              id: invoiceCommunications.id,
              invoiceId: invoiceCommunications.invoice_id,
              channel: invoiceCommunications.channel,
              action: invoiceCommunications.action,
            })
            .from(invoiceCommunications)
            .where(
              and(
                eq(invoiceCommunications.business_id, businessId),
                inArray(invoiceCommunications.id, ids.invoiceCommunicationIds)
              )
            )
        : Promise.resolve([]),
      ids.userIds.length
        ? db
            .select({
              id: users.id,
              firstName: users.first_name,
              lastName: users.last_name,
              email: users.email,
            })
            .from(users)
            .where(inArray(users.id, ids.userIds))
        : Promise.resolve([]),
    ]);

    return {
      itemRows,
      partyRows,
      categoryRows,
      stockEntryRows,
      invoiceRows,
      paymentRows,
      creditNoteRows,
      unitRows,
      invoiceCommunicationRows,
      userRows,
    };
  }
}

export const auditRepository = new AuditRepository();
