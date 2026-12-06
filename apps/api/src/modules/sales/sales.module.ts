import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryModule } from "../inventory/inventory.module";
import { RecipesModule } from "../recipes/recipes.module";
import { SalesController } from "./sales.controller";
import { SalesService } from "./sales.service";

@Module({
  imports: [InventoryModule, RecipesModule],
  controllers: [SalesController],
  providers: [SalesService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [SalesService],
})
export class SalesModule {}
