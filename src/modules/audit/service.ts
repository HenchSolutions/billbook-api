import type { AuditLogListResponseDto } from "../../dtos";
import { toAuditLogResponseDto } from "../../dtos";
import { auditRepository } from "./repository";

export class AuditService {
  async logAction(
    businessId: number,
    userId: number,
    action: string,
    resourceType: string,
    resourceId: number,
    details?: Record<string, unknown>
  ) {
    return auditRepository.createAuditLog({
      businessId,
      userId,
      action,
      resourceType,
      resourceId,
      details: details || null,
    });
  }

  async getAuditLogs(
    businessId: number,
    limit: number = 50,
    offset: number = 0
  ): Promise<AuditLogListResponseDto> {
    const logs = await auditRepository.getAuditLogs(businessId, limit, offset);

    return {
      logs: logs.map(toAuditLogResponseDto),
      page: Math.floor(offset / limit) + 1,
      pageSize: limit,
      count: logs.length,
    };
  }

  async getAuditLogsByAction(
    businessId: number,
    action: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<AuditLogListResponseDto> {
    const logs = await auditRepository.getAuditLogsByAction(businessId, action, limit, offset);

    return {
      logs: logs.map(toAuditLogResponseDto),
      page: Math.floor(offset / limit) + 1,
      pageSize: limit,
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
