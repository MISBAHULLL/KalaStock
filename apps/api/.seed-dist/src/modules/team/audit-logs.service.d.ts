import { type CursorPage, type ListAuditLogsQuery } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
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
export declare class AuditLogsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private assertAuditRead;
    /**
     * Lists tenant-isolated audit logs with recursive secret redaction (T36, T42).
     */
    listAuditLogs(tenant: TenantContext, query?: ListAuditLogsQuery): Promise<CursorPage<AuditLogView>>;
    /**
     * Exports tenant-isolated, secret-redacted, formula-safe CSV audit logs (T36, T39, T42).
     */
    exportAuditLogsCsv(tenant: TenantContext, query?: ListAuditLogsQuery): Promise<{
        readonly filename: string;
        readonly csv: string;
        readonly rowCount: number;
    }>;
}
//# sourceMappingURL=audit-logs.service.d.ts.map