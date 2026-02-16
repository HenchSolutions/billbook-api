import type { AuditLogListResponseDto } from "../../dtos/index.js";
import { toAuditLogResponseDto } from "../../dtos/index.js";
import { auditRepository } from "./repository.js";

export class AuditService {
  async logAction(
    businessId: number,
    userId: number,
    action: string,
    resourceType: string,
    resourceId: number,
    details?: Record<string, unknown>,
    actorRole?: string
  ) {
    return auditRepository.createAuditLog({
      businessId,
      userId,
      action,
      resourceType,
      resourceId,
      details: details || null,
      actorRole: actorRole || null,
    });
  }

  /**
   * Paginated audit log retrieval.
   * Accepts page/pageSize (1-indexed) and converts to limit/offset for the repository.
   */
  async getAuditLogs(
    businessId: number,
    page: number = 1,
    pageSize: number = 20
  ): Promise<AuditLogListResponseDto> {
    const limit = pageSize;
    const offset = (page - 1) * pageSize;
    const { logs, total } = await auditRepository.getAuditLogs(businessId, limit, offset);

    return {
      logs: logs.map(toAuditLogResponseDto),
      page,
      pageSize,
      count: total,
    };
  }

  async getAuditLogsByAction(
    businessId: number,
    action: string,
    page: number = 1,
    pageSize: number = 20
  ): Promise<AuditLogListResponseDto> {
    const limit = pageSize;
    const offset = (page - 1) * pageSize;
    const logs = await auditRepository.getAuditLogsByAction(businessId, action, limit, offset);

    return {
      logs: logs.map(toAuditLogResponseDto),
      page,
      pageSize,
      count: logs.length,
    };
  }

  async getAuditLogsByResource(
    businessId: number,
    resourceType: string,
    resourceId: number
  ): Promise<AuditLogListResponseDto> {
    const logs = await auditRepository.getAuditLogsByResource(businessId, resourceType, resourceId);

    return {
      logs: logs.map(toAuditLogResponseDto),
      page: 1,
      pageSize: logs.length,
      count: logs.length,
    };
  }
}

export const auditService = new AuditService();
