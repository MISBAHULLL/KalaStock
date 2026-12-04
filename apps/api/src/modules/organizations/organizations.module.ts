import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { OrganizationsController } from "./organizations.controller";
import { OrganizationsService } from "./organizations.service";

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationsService, AuthGuard, TenantGuard],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
