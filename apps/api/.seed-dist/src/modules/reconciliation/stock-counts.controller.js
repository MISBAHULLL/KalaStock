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
exports.StockCountsController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const stock_counts_service_1 = require("./stock-counts.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
function parseCountId(raw) {
    const parsed = contracts_1.idStringSchema.safeParse(raw);
    if (!parsed.success) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID sesi stock opname tidak valid.");
    }
    return BigInt(parsed.data);
}
let StockCountsController = class StockCountsController {
    stockCountsService;
    constructor(stockCountsService) {
        this.stockCountsService = stockCountsService;
    }
    async createSession(req, body) {
        return this.stockCountsService.createSession(requireTenant(req), body);
    }
    async getSession(req, rawId) {
        return this.stockCountsService.getSession(requireTenant(req), parseCountId(rawId));
    }
    async submitCounts(req, rawId, body) {
        return this.stockCountsService.submitCounts(requireTenant(req), parseCountId(rawId), body);
    }
    async approveAndPost(req, rawId, idempotencyKey, body) {
        if (!idempotencyKey || idempotencyKey.trim().length === 0) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
        }
        const reqWithId = req;
        return this.stockCountsService.approveAndPost(requireTenant(req), parseCountId(rawId), idempotencyKey.trim(), body, reqWithId.requestId);
    }
};
exports.StockCountsController = StockCountsController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.createStockCountSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], StockCountsController.prototype, "createSession", null);
__decorate([
    (0, common_1.Get)(":id"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], StockCountsController.prototype, "getSession", null);
__decorate([
    (0, common_1.Patch)(":id/counts"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.submitStockCountLinesSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], StockCountsController.prototype, "submitCounts", null);
__decorate([
    (0, common_1.Post)(":id/approve"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.CORRECTION_APPROVE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Headers)("idempotency-key")),
    __param(3, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.approveStockCountSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object]),
    __metadata("design:returntype", Promise)
], StockCountsController.prototype, "approveAndPost", null);
exports.StockCountsController = StockCountsController = __decorate([
    (0, common_1.Controller)("stock-counts"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [stock_counts_service_1.StockCountsService])
], StockCountsController);
//# sourceMappingURL=stock-counts.controller.js.map