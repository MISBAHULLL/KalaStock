import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { InventoryDomainService } from "./inventory-domain.service";
import { InventoryQueryService } from "./inventory-query.service";
import { InventoryController } from "./inventory.controller";

@Module({
  controllers: [InventoryController],
  providers: [
    InventoryDomainService,
    InventoryQueryService,
    AuthGuard,
    TenantGuard,
    PermissionsGuard,
  ],
  exports: [InventoryDomainService, InventoryQueryService],
})
export class InventoryModule {}
