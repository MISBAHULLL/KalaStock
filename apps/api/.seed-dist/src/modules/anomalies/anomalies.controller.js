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
exports.AnomaliesController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const anomalies_service_1 = require("./anomalies.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
let AnomaliesController = class AnomaliesController {
    anomaliesService;
    constructor(anomaliesService) {
        this.anomaliesService = anomaliesService;
    }
    async listAnomalies(req, rawQuery) {
        const parsed = contracts_1.listAnomaliesQuerySchema.safeParse(rawQuery);
        if (!parsed.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Filter query anomali tidak valid.");
        }
        const items = await this.anomaliesService.listAnomalies(requireTenant(req), parsed.data);
        return { items };
    }
    async investigateAnomaly(req, rawId, body) {
        const parsedId = contracts_1.idStringSchema.safeParse(rawId);
        if (!parsedId.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "ID anomali tidak valid.");
        }
        const reqWithId = req;
        return this.anomaliesService.investigateAnomaly(requireTenant(req), BigInt(parsedId.data), body, reqWithId.requestId);
    }
};
exports.AnomaliesController = AnomaliesController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AnomaliesController.prototype, "listAnomalies", null);
__decorate([
    (0, common_1.Patch)(":id/investigate"),
    (0, common_1.HttpCode)(200),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)("id")),
    __param(2, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.investigateAnomalySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AnomaliesController.prototype, "investigateAnomaly", null);
exports.AnomaliesController = AnomaliesController = __decorate([
    (0, common_1.Controller)("anomalies"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [anomalies_service_1.AnomaliesService])
], AnomaliesController);
//# sourceMappingURL=anomalies.controller.js.map