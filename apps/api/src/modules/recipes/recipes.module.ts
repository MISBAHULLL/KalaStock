import { Module } from "@nestjs/common";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { RecipesController } from "./recipes.controller";
import { RecipesService } from "./recipes.service";

@Module({
  controllers: [RecipesController],
  providers: [RecipesService, AuthGuard, TenantGuard, PermissionsGuard],
  exports: [RecipesService],
})
export class RecipesModule {}
