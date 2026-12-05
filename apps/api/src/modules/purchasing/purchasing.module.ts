import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryModule } from "../inventory/inventory.module";
import { OpeningBalanceController } from "./opening-balance.controller";
import { OpeningBalanceService } from "./opening-balance.service";
import { PurchasesController } from "./purchases.controller";
import { PurchasesService } from "./purchases.service";
import { SuppliersController } from "./suppliers.controller";
import { SuppliersService } from "./suppliers.service";

@Module({
  imports: [InventoryModule],
  controllers: [SuppliersController, OpeningBalanceController, PurchasesController],
  providers: [
    SuppliersService,
    OpeningBalanceService,
    PurchasesService,
    AuthGuard,
    TenantGuard,
    PermissionsGuard,
  ],
  exports: [SuppliersService, OpeningBalanceService, PurchasesService],
})
export class PurchasingModule {}
