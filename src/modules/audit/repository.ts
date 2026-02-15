import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/client";
import { auditLogs } from "../../db/schema";

export class AuditRepository {
  async createAuditLog(data: {
    businessId: number;
    userId: number;
    action: string;
    resourceType: string;
    resourceId: number;
    details: Record<string, unknown> | null;
  }) {
    const result = await db
      .insert(auditLogs)
      .values({
        business_id: data.businessId,
        user_id: data.userId,
        action: data.action,
        resource_type: data.resourceType,
        resource_id: data.resourceId,
        changes: data.details ? JSON.stringify(data.details) : null,
      })
      .returning();
    return result[0];
  }

  async getAuditLogs(businessId: number, limit: number = 50, offset: number = 0) {
    return db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.business_id, businessId))
      .orderBy(desc(auditLogs.created_at))
      .limit(limit)
      .offset(offset);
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
