import type { AuditLogListResponseDto } from "../../dtos/index.js";
import { toAuditLogResponseDto } from "../../dtos/index.js";
import type { AuditFilters } from "../../utils/validation/index.js";
import { enrichAuditLogsWithReadableData } from "./enricher.js";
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
    pageSize: number = 20,
    filters: AuditFilters = {}
  ): Promise<AuditLogListResponseDto> {
    const limit = pageSize;
    const offset = (page - 1) * pageSize;
    const { logs, total } = await auditRepository.getAuditLogs(businessId, limit, offset, filters);

    const auditLogs = logs.map(toAuditLogResponseDto);
    const enrichedLogs = await enrichAuditLogsWithReadableData(businessId, auditLogs);

    return {
      logs: enrichedLogs,
      page,
      pageSize,
      count: total,
    };
  }

  /** People who appear in this business's log, for the "who" filter. */
  async getAuditUsers(businessId: number) {
    const rows = await auditRepository.getAuditUsers(businessId);
    return rows
      .map((row) => ({
        id: row.id,
        name: [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || row.email,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getAuditLogsByResource(
    businessId: number,
    resourceType: string,
    resourceId: number
  ): Promise<AuditLogListResponseDto> {
    const logs = await auditRepository.getAuditLogsByResource(businessId, resourceType, resourceId);

    const auditLogs = logs.map(toAuditLogResponseDto);
    const enrichedLogs = await enrichAuditLogsWithReadableData(businessId, auditLogs);

    return {
      logs: enrichedLogs,
      page: 1,
      pageSize: logs.length,
      count: logs.length,
    };
  }
}

export const auditService = new AuditService();
