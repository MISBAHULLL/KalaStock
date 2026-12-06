import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryModule } from "../inventory/inventory.module";
import { RecipesModule } from "../recipes/recipes.module";
import { ProductionController } from "./production.controller";
import { ProductionService } from "./production.service";

@Module({
  imports: [InventoryModule, RecipesModule],
  controllers: [ProductionController],
  providers: [ProductionService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [ProductionService],
})
export class ProductionModule {}
