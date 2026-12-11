"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReconciliationModule = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const inventory_module_1 = require("../inventory/inventory.module");
const recipes_module_1 = require("../recipes/recipes.module");
const stock_counts_controller_1 = require("./stock-counts.controller");
const stock_counts_service_1 = require("./stock-counts.service");
const waste_controller_1 = require("./waste.controller");
const waste_service_1 = require("./waste.service");
let ReconciliationModule = class ReconciliationModule {
};
exports.ReconciliationModule = ReconciliationModule;
exports.ReconciliationModule = ReconciliationModule = __decorate([
    (0, common_1.Module)({
        imports: [inventory_module_1.InventoryModule, recipes_module_1.RecipesModule],
        controllers: [waste_controller_1.WasteController, stock_counts_controller_1.StockCountsController],
        providers: [waste_service_1.WasteService, stock_counts_service_1.StockCountsService, auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard],
        exports: [waste_service_1.WasteService, stock_counts_service_1.StockCountsService],
    })
], ReconciliationModule);
//# sourceMappingURL=reconciliation.module.js.map