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
exports.SuppliersController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const zod_validation_pipe_1 = require("../../common/pipes/zod-validation.pipe");
const suppliers_service_1 = require("./suppliers.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
let SuppliersController = class SuppliersController {
    suppliersService;
    constructor(suppliersService) {
        this.suppliersService = suppliersService;
    }
    async listSuppliers(req, search) {
        const items = await this.suppliersService.listSuppliers(requireTenant(req), search);
        return { items };
    }
    async createSupplier(req, body) {
        return this.suppliersService.createSupplier(requireTenant(req), body);
    }
};
exports.SuppliersController = SuppliersController;
__decorate([
    (0, common_1.Get)(),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.PURCHASE_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)("search")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SuppliersController.prototype, "listSuppliers", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(201),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.PURCHASE_WRITE),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(contracts_1.createSupplierSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SuppliersController.prototype, "createSupplier", null);
exports.SuppliersController = SuppliersController = __decorate([
    (0, common_1.Controller)("suppliers"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [suppliers_service_1.SuppliersService])
], SuppliersController);
//# sourceMappingURL=suppliers.controller.js.map