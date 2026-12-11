"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryModule = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const inventory_domain_service_1 = require("./inventory-domain.service");
const inventory_query_service_1 = require("./inventory-query.service");
const inventory_controller_1 = require("./inventory.controller");
let InventoryModule = class InventoryModule {
};
exports.InventoryModule = InventoryModule;
exports.InventoryModule = InventoryModule = __decorate([
    (0, common_1.Module)({
        controllers: [inventory_controller_1.InventoryController],
        providers: [
            inventory_domain_service_1.InventoryDomainService,
            inventory_query_service_1.InventoryQueryService,
            auth_guard_1.AuthGuard,
            tenant_guard_1.TenantGuard,
            permissions_guard_1.PermissionsGuard,
        ],
        exports: [inventory_domain_service_1.InventoryDomainService, inventory_query_service_1.InventoryQueryService],
    })
], InventoryModule);
//# sourceMappingURL=inventory.module.js.map