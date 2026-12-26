import { and, count, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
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
import type { AuditLookupIds, AuditLookupRows } from "../../types/audit.types.js";
import { getClientIpFromContext } from "../../utils/request-context.js";
import type { AuditFilters } from "../../utils/validation/index.js";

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
  async getAuditLogs(
    businessId: number,
    limit: number = 50,
    offset: number = 0,
    filters: AuditFilters = {}
  ) {
    const { action, resourceType, userId, startDate, endDate } = filters;
    const whereClause = and(
      eq(auditLogs.business_id, businessId),
      action ? eq(auditLogs.action, action) : undefined,
      resourceType ? inArray(auditLogs.resource_type, resourceType) : undefined,
      userId ? eq(auditLogs.user_id, userId) : undefined,
      startDate
        ? gte(auditLogs.created_at, new Date(`${startDate}T00:00:00.000+05:30`))
        : undefined,
      endDate ? lte(auditLogs.created_at, new Date(`${endDate}T23:59:59.999+05:30`)) : undefined
    );
    const [logs, totalResult] = await Promise.all([
      db
        .select()
        .from(auditLogs)
        .where(whereClause)
        .orderBy(desc(auditLogs.created_at), desc(auditLogs.id))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(auditLogs).where(whereClause),
    ]);

    return { logs, total: totalResult[0]?.total ?? 0 };
  }

  async getAuditUsers(businessId: number) {
    return db
      .selectDistinct({
        id: users.id,
        firstName: users.first_name,
        lastName: users.last_name,
        email: users.email,
      })
      .from(auditLogs)
      .innerJoin(users, eq(auditLogs.user_id, users.id))
      .where(eq(auditLogs.business_id, businessId));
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
