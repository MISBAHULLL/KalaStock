"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const global_http_exception_filter_1 = require("./common/filters/global-http-exception.filter");
const request_id_middleware_1 = require("./common/http/request-id.middleware");
const security_middleware_1 = require("./common/http/security.middleware");
const database_module_1 = require("./database/database.module");
const health_controller_1 = require("./health.controller");
const anomalies_module_1 = require("./modules/anomalies/anomalies.module");
const auth_module_1 = require("./modules/auth/auth.module");
const catalog_module_1 = require("./modules/catalog/catalog.module");
const corrections_module_1 = require("./modules/corrections/corrections.module");
const imports_module_1 = require("./modules/imports/imports.module");
const inventory_module_1 = require("./modules/inventory/inventory.module");
const notifications_module_1 = require("./modules/notifications/notifications.module");
const organizations_module_1 = require("./modules/organizations/organizations.module");
const production_module_1 = require("./modules/production/production.module");
const purchasing_module_1 = require("./modules/purchasing/purchasing.module");
const recipes_module_1 = require("./modules/recipes/recipes.module");
const reconciliation_module_1 = require("./modules/reconciliation/reconciliation.module");
const reports_module_1 = require("./modules/reports/reports.module");
const sales_module_1 = require("./modules/sales/sales.module");
const team_module_1 = require("./modules/team/team.module");
let AppModule = class AppModule {
    configure(consumer) {
        consumer.apply(request_id_middleware_1.RequestIdMiddleware, security_middleware_1.SecurityHardeningMiddleware).forRoutes("*");
    }
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            database_module_1.DatabaseModule,
            auth_module_1.AuthModule,
            organizations_module_1.OrganizationsModule,
            catalog_module_1.CatalogModule,
            inventory_module_1.InventoryModule,
            purchasing_module_1.PurchasingModule,
            recipes_module_1.RecipesModule,
            production_module_1.ProductionModule,
            sales_module_1.SalesModule,
            anomalies_module_1.AnomaliesModule,
            imports_module_1.ImportsModule,
            reconciliation_module_1.ReconciliationModule,
            corrections_module_1.CorrectionsModule,
            reports_module_1.ReportsModule,
            notifications_module_1.NotificationsModule,
            team_module_1.TeamModule,
        ],
        controllers: [health_controller_1.HealthController],
        providers: [
            {
                provide: core_1.APP_FILTER,
                useClass: global_http_exception_filter_1.GlobalHttpExceptionFilter,
            },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map