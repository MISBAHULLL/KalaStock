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
exports.InventoryController = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_1 = require("../../common/auth/permissions");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const require_permissions_decorator_1 = require("../../common/auth/require-permissions.decorator");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const domain_exception_1 = require("../../common/errors/domain.exception");
const inventory_query_service_1 = require("./inventory-query.service");
function requireTenant(req) {
    if (!req.tenantContext) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return req.tenantContext;
}
function parseOptionalBigInt(raw, fieldName) {
    if (!raw)
        return undefined;
    const parsed = contracts_1.idStringSchema.safeParse(raw);
    if (!parsed.success) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Parameter ${fieldName} tidak valid.`);
    }
    return BigInt(parsed.data);
}
let InventoryController = class InventoryController {
    inventoryQueryService;
    constructor(inventoryQueryService) {
        this.inventoryQueryService = inventoryQueryService;
    }
    async listBalances(req, rawCursor, rawLimit) {
        const pageQuery = contracts_1.cursorPageQuerySchema.safeParse({
            cursor: rawCursor,
            limit: rawLimit,
        });
        if (!pageQuery.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Parameter pagination tidak valid.");
        }
        const cursor = parseOptionalBigInt(pageQuery.data.cursor, "cursor");
        return this.inventoryQueryService.listBalances(requireTenant(req), {
            ...(cursor !== undefined ? { cursor } : {}),
            limit: pageQuery.data.limit,
        });
    }
    async listMovements(req, rawItemId, rawCursor, rawLimit) {
        const pageQuery = contracts_1.cursorPageQuerySchema.safeParse({
            cursor: rawCursor,
            limit: rawLimit,
        });
        if (!pageQuery.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Parameter pagination tidak valid.");
        }
        const itemId = parseOptionalBigInt(rawItemId, "itemId");
        const cursor = parseOptionalBigInt(pageQuery.data.cursor, "cursor");
        return this.inventoryQueryService.listMovements(requireTenant(req), {
            ...(itemId !== undefined ? { itemId } : {}),
            ...(cursor !== undefined ? { cursor } : {}),
            limit: pageQuery.data.limit,
        });
    }
    async reconcile(req) {
        return this.inventoryQueryService.reconcileOutletLedger(requireTenant(req));
    }
};
exports.InventoryController = InventoryController;
__decorate([
    (0, common_1.Get)("balances"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)("cursor")),
    __param(2, (0, common_1.Query)("limit")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "listBalances", null);
__decorate([
    (0, common_1.Get)("movements"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.INVENTORY_READ),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)("itemId")),
    __param(2, (0, common_1.Query)("cursor")),
    __param(3, (0, common_1.Query)("limit")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "listMovements", null);
__decorate([
    (0, common_1.Get)("reconciliation"),
    (0, require_permissions_decorator_1.RequirePermissions)(permissions_1.PERMISSIONS.AUDIT_READ),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], InventoryController.prototype, "reconcile", null);
exports.InventoryController = InventoryController = __decorate([
    (0, common_1.Controller)("inventory"),
    (0, common_1.UseGuards)(auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard),
    __metadata("design:paramtypes", [inventory_query_service_1.InventoryQueryService])
], InventoryController);
//# sourceMappingURL=inventory.controller.js.map