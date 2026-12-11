"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CorrectionsModule = void 0;
const common_1 = require("@nestjs/common");
const auth_guard_1 = require("../../common/auth/auth.guard");
const permissions_guard_1 = require("../../common/auth/permissions.guard");
const tenant_guard_1 = require("../../common/auth/tenant.guard");
const inventory_module_1 = require("../inventory/inventory.module");
const corrections_controller_1 = require("./corrections.controller");
const corrections_service_1 = require("./corrections.service");
const sales_refunds_controller_1 = require("./sales-refunds.controller");
const sales_refunds_service_1 = require("./sales-refunds.service");
let CorrectionsModule = class CorrectionsModule {
};
exports.CorrectionsModule = CorrectionsModule;
exports.CorrectionsModule = CorrectionsModule = __decorate([
    (0, common_1.Module)({
        imports: [inventory_module_1.InventoryModule],
        controllers: [sales_refunds_controller_1.SalesRefundsController, corrections_controller_1.CorrectionsController],
        providers: [sales_refunds_service_1.SalesRefundsService, corrections_service_1.CorrectionsService, auth_guard_1.AuthGuard, tenant_guard_1.TenantGuard, permissions_guard_1.PermissionsGuard],
        exports: [sales_refunds_service_1.SalesRefundsService, corrections_service_1.CorrectionsService],
    })
], CorrectionsModule);
//# sourceMappingURL=corrections.module.js.map