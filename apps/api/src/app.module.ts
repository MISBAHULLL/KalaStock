import { MiddlewareConsumer, Module, type NestModule } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { GlobalHttpExceptionFilter } from "./common/filters/global-http-exception.filter";
import { RequestIdMiddleware } from "./common/http/request-id.middleware";
import { SecurityHardeningMiddleware } from "./common/http/security.middleware";
import { DatabaseModule } from "./database/database.module";
import { HealthController } from "./health.controller";
import { AnomaliesModule } from "./modules/anomalies/anomalies.module";
import { AuthModule } from "./modules/auth/auth.module";
import { CatalogModule } from "./modules/catalog/catalog.module";
import { CorrectionsModule } from "./modules/corrections/corrections.module";
import { ImportsModule } from "./modules/imports/imports.module";
import { InventoryModule } from "./modules/inventory/inventory.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import { ProductionModule } from "./modules/production/production.module";
import { PurchasingModule } from "./modules/purchasing/purchasing.module";
import { RecipesModule } from "./modules/recipes/recipes.module";
import { ReconciliationModule } from "./modules/reconciliation/reconciliation.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { SalesModule } from "./modules/sales/sales.module";
import { TeamModule } from "./modules/team/team.module";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    OrganizationsModule,
    CatalogModule,
    InventoryModule,
    PurchasingModule,
    RecipesModule,
    ProductionModule,
    SalesModule,
    AnomaliesModule,
    ImportsModule,
    ReconciliationModule,
    CorrectionsModule,
    ReportsModule,
    NotificationsModule,
    TeamModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware, SecurityHardeningMiddleware).forRoutes("*");
  }
}
