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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuditLogsController = exports.TeamController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const audit_logs_service_1 = require("./audit-logs.service");
const team_service_1 = require("./team.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
let TeamController = class TeamController {
    teamService;
    constructor(teamService) {
        this.teamService = teamService;
    }
    async listMembers(req) {
        const items = await this.teamService.listMembers(requireTenant(req));
        return { items };
    }
    async inviteMember(req, body) {
        const reqWithId = req;
        return this.teamService.inviteMember(requireTenant(req), body, reqWithId.requestId);
    }
    async updateMember(req, rawId, body) {
        const parsedId = contracts_1.idStringSchema.safeParse(rawId);
        if (!parsedId.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID anggota tim tidak valid.");
        }
        const reqWithId = req;
        return this.teamService.updateMember(requireTenant(req), BigInt(parsedId.data), body, reqWithId.requestId);
    }
};
exports.TeamController = TeamController;
__decorate([
    (0, common_1.Get)("members"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.TEAM_MANAGE),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], TeamController.prototype, "listMembers", null);
__decorate([
    (0, common_1.Post)("invitations"),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.TEAM_MANAGE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.inviteTeamMemberSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], TeamController.prototype, "inviteMember", null);
__decorate([
    (0, common_1.Patch)("members/:id"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.TEAM_MANAGE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.updateTeamMemberSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], TeamController.prototype, "updateMember", null);
exports.TeamController = TeamController = __decorate([
    (0, common_1.Controller)("team"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [team_service_1.TeamService])
], TeamController);
let AuditLogsController = class AuditLogsController {
    auditLogsService;
    constructor(auditLogsService) {
        this.auditLogsService = auditLogsService;
    }
    async listAuditLogs(req, rawQuery) {
        const parsed = contracts_1.listAuditLogsQuerySchema.safeParse(rawQuery);
        if (!parsed.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Filter query audit log tidak valid.");
        }
        return this.auditLogsService.listAuditLogs(requireTenant(req), parsed.data);
    }
    async exportAuditLogs(req, rawQuery, res) {
        const parsed = contracts_1.listAuditLogsQuerySchema.safeParse(rawQuery);
        if (!parsed.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Filter ekspor audit log tidak valid.");
        }
        const result = await this.auditLogsService.exportAuditLogsCsv(requireTenant(req), parsed.data);
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
        res.status(200).send(result.csv);
    }
};
exports.AuditLogsController = AuditLogsController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.AUDIT_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuditLogsController.prototype, "listAuditLogs", null);
__decorate([
    (0, common_1.Get)("export"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.AUDIT_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], AuditLogsController.prototype, "exportAuditLogs", null);
exports.AuditLogsController = AuditLogsController = __decorate([
    (0, common_1.Controller)("audit-logs"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [audit_logs_service_1.AuditLogsService])
], AuditLogsController);
//# sourceMappingURL=team.controller.js.map