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
exports.SalesRefundsController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const sales_refunds_service_1 = require("./sales-refunds.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
function parseOrderId(raw) {
    const parsed = contracts_1.idStringSchema.safeParse(raw);
    if (!parsed.success) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID transaksi penjualan tidak valid.");
    }
    return BigInt(parsed.data);
}
let SalesRefundsController = class SalesRefundsController {
    refundsService;
    constructor(refundsService) {
        this.refundsService = refundsService;
    }
    async listRefunds(req, rawOrderId) {
        const items = await this.refundsService.listRefunds(requireTenant(req), parseOrderId(rawOrderId));
        return { items };
    }
    async postRefund(req, rawOrderId, body) {
        const reqWithId = req;
        return this.refundsService.postRefund(requireTenant(req), parseOrderId(rawOrderId), body, reqWithId.requestId);
    }
};
exports.SalesRefundsController = SalesRefundsController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.SALES_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("orderId")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SalesRefundsController.prototype, "listRefunds", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.CORRECTION_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("orderId")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.createSalesRefundSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], SalesRefundsController.prototype, "postRefund", null);
exports.SalesRefundsController = SalesRefundsController = __decorate([
    (0, common_1.Controller)("sales-orders/:orderId/refunds"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [sales_refunds_service_1.SalesRefundsService])
], SalesRefundsController);
//# sourceMappingURL=sales-refunds.controller.js.map