"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PurchasingModule = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const inventory_module_1 = require("../inventory/inventory.module");
const opening_balance_controller_1 = require("./opening-balance.controller");
const opening_balance_service_1 = require("./opening-balance.service");
const purchases_controller_1 = require("./purchases.controller");
const purchases_service_1 = require("./purchases.service");
const suppliers_controller_1 = require("./suppliers.controller");
const suppliers_service_1 = require("./suppliers.service");
let PurchasingModule = class PurchasingModule {
};
exports.PurchasingModule = PurchasingModule;
exports.PurchasingModule = PurchasingModule = __decorate([
    (0, common_1.Module)({
        imports: [inventory_module_1.InventoryModule],
        controllers: [suppliers_controller_1.SuppliersController, opening_balance_controller_1.OpeningBalanceController, purchases_controller_1.PurchasesController],
        providers: [
            suppliers_service_1.SuppliersService,
            opening_balance_service_1.OpeningBalanceService,
            purchases_service_1.PurchasesService,
            auth_guard_1.AuthGuard,
            tenant_guard_1.TenantGuard,
            permissions_guard_1.PermissionsGuard,
        ],
        exports: [suppliers_service_1.SuppliersService, opening_balance_service_1.OpeningBalanceService, purchases_service_1.PurchasesService],
    })
], PurchasingModule);
//# sourceMappingURL=purchasing.module.js.map