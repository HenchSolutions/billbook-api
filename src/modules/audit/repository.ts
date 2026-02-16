import { eq, and, desc, count } from "drizzle-orm";
import { db } from "../../db/client.js";
import { auditLogs } from "../../db/schema/index.js";

export class AuditRepository {
  async createAuditLog(data: {
    businessId: number;
    userId: number;
    action: string;
    resourceType: string;
    resourceId: number;
    details: Record<string, unknown> | null;
    actorRole?: string | null;
  }) {
    const result = await db
      .insert(auditLogs)
      .values({
        business_id: data.businessId,
        user_id: data.userId,
        actor_role: data.actorRole || null,
        action: data.action,
        resource_type: data.resourceType,
        resource_id: data.resourceId,
        changes: data.details ? JSON.stringify(data.details) : null,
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
    return db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.business_id, businessId), eq(auditLogs.action, action)))
      .orderBy(desc(auditLogs.created_at))
      .limit(limit)
      .offset(offset);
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
}

export const auditRepository = new AuditRepository();
