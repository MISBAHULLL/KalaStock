import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { SalesModule } from "../sales/sales.module";
import { ImportsController } from "./imports.controller";
import { ImportsService } from "./imports.service";

@Module({
  imports: [SalesModule],
  controllers: [ImportsController],
  providers: [ImportsService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [ImportsService],
})
export class ImportsModule {}
