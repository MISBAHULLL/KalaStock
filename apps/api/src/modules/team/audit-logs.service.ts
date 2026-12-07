import { Injectable } from "@nestjs/common";
import {
  DEFAULT_PAGE_LIMIT,
  ERROR_CODES,
  MAX_PAGE_LIMIT,
  type CursorPage,
  type ListAuditLogsQuery,
} from "@kalastock/contracts";
import { serializeFormulaSafeCsv } from "@kalastock/domain";
import { PERMISSIONS } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import { redactAuditState } from "./team.helpers";

export interface AuditLogView {
  readonly id: string;
  readonly organizationId: string;
  readonly outletId: string | null;
  readonly actorId: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly previousState: Record<string, unknown> | null;
  readonly newState: Record<string, unknown> | null;
  readonly reason: string | null;
  readonly correlationId: string;
  readonly createdAt: string;
}

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertAuditRead(tenant: TenantContext): void {
    if (!tenant.permissions.has(PERMISSIONS.AUDIT_READ)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin audit.read diperlukan untuk melihat atau mengekspor audit log.",
      );
    }
  }

  /**
   * Lists tenant-isolated audit logs with recursive secret redaction (T36, T42).
   */
  async listAuditLogs(
    tenant: TenantContext,
    query: ListAuditLogsQuery = {},
  ): Promise<CursorPage<AuditLogView>> {
    this.assertAuditRead(tenant);

    const limit = Math.min(Math.max(query.limit ?? DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);
    const cursorId = query.cursor ? BigInt(query.cursor) : undefined;

    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.auditLog.findMany({
        where: {
          ...(query.action ? { action: query.action } : {}),
          ...(query.entityType ? { entityType: query.entityType } : {}),
          ...(cursorId !== undefined ? { id: { lt: cursorId } } : {}),
        },
        orderBy: { id: "desc" },
        take: limit + 1,
      }),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]!.id.toString() : null;

    return {
      items: pageRows.map((row) => ({
        id: row.id.toString(),
        organizationId: row.organizationId.toString(),
        outletId: row.outletId ? row.outletId.toString() : null,
        actorId: row.actorId ? row.actorId.toString() : null,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId.toString(),
        previousState: redactAuditState(row.previousState),
        newState: redactAuditState(row.newState),
        reason: row.reason,
        correlationId: row.correlationId,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor,
    };
  }

  /**
   * Exports tenant-isolated, secret-redacted, formula-safe CSV audit logs (T36, T39, T42).
   */
  async exportAuditLogsCsv(
    tenant: TenantContext,
    query: ListAuditLogsQuery = {},
  ): Promise<{ readonly filename: string; readonly csv: string; readonly rowCount: number }> {
    const page = await this.listAuditLogs(tenant, {
      ...query,
      limit: Math.min(query.limit ?? MAX_PAGE_LIMIT, MAX_PAGE_LIMIT),
    });

    const headers = [
      "id",
      "created_at",
      "actor_id",
      "action",
      "entity_type",
      "entity_id",
      "reason",
      "correlation_id",
      "previous_state",
      "new_state",
    ];
    const rows = page.items.map((item) => [
      item.id,
      item.createdAt,
      item.actorId ?? "",
      item.action,
      item.entityType,
      item.entityId,
      item.reason ?? "",
      item.correlationId,
      item.previousState ? JSON.stringify(item.previousState) : "",
      item.newState ? JSON.stringify(item.newState) : "",
    ]);

    return {
      filename: "kalastock-audit-logs.csv",
      csv: serializeFormulaSafeCsv(headers, rows),
      rowCount: rows.length,
    };
  }
}
