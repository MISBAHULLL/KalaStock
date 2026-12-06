import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryModule } from "../inventory/inventory.module";
import { RecipesModule } from "../recipes/recipes.module";
import { StockCountsController } from "./stock-counts.controller";
import { StockCountsService } from "./stock-counts.service";
import { WasteController } from "./waste.controller";
import { WasteService } from "./waste.service";

@Module({
  imports: [InventoryModule, RecipesModule],
  controllers: [WasteController, StockCountsController],
  providers: [WasteService, StockCountsService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [WasteService, StockCountsService],
})
export class ReconciliationModule {}
