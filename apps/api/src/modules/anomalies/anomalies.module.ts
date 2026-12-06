import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { AnomaliesController } from "./anomalies.controller";
import { AnomaliesService } from "./anomalies.service";

@Module({
  controllers: [AnomaliesController],
  providers: [AnomaliesService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [AnomaliesService],
})
export class AnomaliesModule {}
