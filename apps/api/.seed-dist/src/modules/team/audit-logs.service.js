"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditLogsService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const team_helpers_1 = require("./team.helpers");
let AuditLogsService = class AuditLogsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    assertAuditRead(tenant) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.AUDIT_READ)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin audit.read diperlukan untuk melihat atau mengekspor audit log.");
        }
    }
    /**
     * Lists tenant-isolated audit logs with recursive secret redaction (T36, T42).
     */
    async listAuditLogs(tenant, query = {}) {
        this.assertAuditRead(tenant);
        const limit = Math.min(Math.max(query.limit ?? contracts_1.DEFAULT_PAGE_LIMIT, 1), contracts_1.MAX_PAGE_LIMIT);
        const cursorId = query.cursor ? BigInt(query.cursor) : undefined;
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.auditLog.findMany({
            where: {
                ...(query.action ? { action: query.action } : {}),
                ...(query.entityType ? { entityType: query.entityType } : {}),
                ...(cursorId !== undefined ? { id: { lt: cursorId } } : {}),
            },
            orderBy: { id: "desc" },
            take: limit + 1,
        }));
        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? pageRows[pageRows.length - 1].id.toString() : null;
        return {
            items: pageRows.map((row) => ({
                id: row.id.toString(),
                organizationId: row.organizationId.toString(),
                outletId: row.outletId ? row.outletId.toString() : null,
                actorId: row.actorId ? row.actorId.toString() : null,
                action: row.action,
                entityType: row.entityType,
                entityId: row.entityId.toString(),
                previousState: (0, team_helpers_1.redactAuditState)(row.previousState),
                newState: (0, team_helpers_1.redactAuditState)(row.newState),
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
    async exportAuditLogsCsv(tenant, query = {}) {
        const page = await this.listAuditLogs(tenant, {
            ...query,
            limit: Math.min(query.limit ?? contracts_1.MAX_PAGE_LIMIT, contracts_1.MAX_PAGE_LIMIT),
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
            csv: (0, domain_1.serializeFormulaSafeCsv)(headers, rows),
            rowCount: rows.length,
        };
    }
};
exports.AuditLogsService = AuditLogsService;
exports.AuditLogsService = AuditLogsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuditLogsService);
//# sourceMappingURL=audit-logs.service.js.map