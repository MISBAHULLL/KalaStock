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
exports.ImportsController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const imports_service_1 = require("./imports.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
function parseBatchId(raw) {
    const parsed = contracts_1.idStringSchema.safeParse(raw);
    if (!parsed.success) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID batch impor tidak valid.");
    }
    return BigInt(parsed.data);
}
let ImportsController = class ImportsController {
    importsService;
    constructor(importsService) {
        this.importsService = importsService;
    }
    async listMappings(req) {
        const items = await this.importsService.listPosMenuMappings(requireTenant(req));
        return { items };
    }
    async upsertMapping(req, body) {
        return this.importsService.upsertPosMenuMapping(requireTenant(req), body);
    }
    async stageCsvImport(req, body) {
        return this.importsService.stageCsvImport(requireTenant(req), body);
    }
    async processImportBatch(req, rawId) {
        return this.importsService.processImportBatch(requireTenant(req), parseBatchId(rawId));
    }
    async getImportBatch(req, rawId) {
        return this.importsService.getImportBatch(requireTenant(req), parseBatchId(rawId));
    }
};
exports.ImportsController = ImportsController;
__decorate([
    (0, common_1.Get)("mappings"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.SALES_IMPORT),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ImportsController.prototype, "listMappings", null);
__decorate([
    (0, common_1.Post)("mappings"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.MAPPING_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.upsertPosMenuMappingSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ImportsController.prototype, "upsertMapping", null);
__decorate([
    (0, common_1.Post)("batches"),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.SALES_IMPORT),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.stageCsvImportSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ImportsController.prototype, "stageCsvImport", null);
__decorate([
    (0, common_1.Post)("batches/:id/process"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.SALES_IMPORT, permissions_1.PERMISSIONS.SALES_POST),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ImportsController.prototype, "processImportBatch", null);
__decorate([
    (0, common_1.Get)("batches/:id"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.SALES_IMPORT),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ImportsController.prototype, "getImportBatch", null);
exports.ImportsController = ImportsController = __decorate([
    (0, common_1.Controller)("imports"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [imports_service_1.ImportsService])
], ImportsController);
//# sourceMappingURL=imports.controller.js.map