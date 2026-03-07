import { InferSelectModel } from "drizzle-orm";
import { auditLogs } from "../db/schema/index.js";

// Audit Response DTOs

type AuditLogRow = InferSelectModel<typeof auditLogs>;

export interface AuditLogResponseDto {
  id: number;
  businessId: number;
  actorUserId: number | null;
  actorName?: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: number | null;
  resourceName?: string | null;
  changes: unknown | null;
  createdAt: Date;
}

export interface AuditLogListResponseDto {
  logs: AuditLogResponseDto[];
  page: number;
  pageSize: number;
  count: number;
}

// Mapper function

export function toAuditLogResponseDto(log: AuditLogRow): AuditLogResponseDto {
  return {
    id: log.id,
    businessId: log.business_id,
    actorUserId: log.user_id,
    actorRole: log.actor_role,
    action: log.action,
    resourceType: log.resource_type,
    resourceId: log.resource_id,
    changes: log.changes ? JSON.parse(log.changes) : null,
    createdAt: log.created_at,
  };
}
