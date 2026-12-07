import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryModule } from "../inventory/inventory.module";
import { CorrectionsController } from "./corrections.controller";
import { CorrectionsService } from "./corrections.service";
import { SalesRefundsController } from "./sales-refunds.controller";
import { SalesRefundsService } from "./sales-refunds.service";

@Module({
  imports: [InventoryModule],
  controllers: [SalesRefundsController, CorrectionsController],
  providers: [SalesRefundsService, CorrectionsService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [SalesRefundsService, CorrectionsService],
})
export class CorrectionsModule {}
