import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  createRecipeDraftSchema,
  ERROR_CODES,
  idStringSchema,
  isoTimestampSchema,
  publishRecipeSchema,
  updateRecipeDraftSchema,
  type CreateRecipeDraftRequest,
  type PublishRecipeRequest,
  type UpdateRecipeDraftRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { RecipesService } from "./recipes.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseRecipeId(raw: string): bigint {
  const parsed = idStringSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID resep tidak valid.");
  }
  return BigInt(parsed.data);
}

@Controller("recipes")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class RecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.RECIPE_READ)
  async listRecipes(@Req() req: AuthenticatedRequest) {
    const items = await this.recipesService.listRecipes(requireTenant(req));
    return { items };
  }

  @Get(":id/cost")
  @RequirePermissions(PERMISSIONS.RECIPE_READ, PERMISSIONS.COST_READ)
  async estimateRecipeCost(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Query("asOf") rawAsOf?: string,
  ) {
    let asOf: Date | undefined;
    if (rawAsOf !== undefined && rawAsOf.trim() !== "") {
      const parsed = isoTimestampSchema.safeParse(rawAsOf);
      if (!parsed.success) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Parameter asOf harus berupa timestamp ISO-8601 yang valid.",
        );
      }
      asOf = new Date(parsed.data);
    }
    return this.recipesService.estimateRecipeCost(
      requireTenant(req),
      parseRecipeId(rawId),
      asOf,
    );
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.RECIPE_WRITE)
  async createDraft(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createRecipeDraftSchema)) body: CreateRecipeDraftRequest,
  ) {
    return this.recipesService.createDraft(requireTenant(req), body);
  }

  @Patch(":id")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.RECIPE_WRITE)
  async updateDraft(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(updateRecipeDraftSchema)) body: UpdateRecipeDraftRequest,
  ) {
    return this.recipesService.updateDraft(requireTenant(req), parseRecipeId(rawId), body);
  }

  @Post(":id/publish")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.RECIPE_PUBLISH)
  async publishRecipe(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(publishRecipeSchema)) body: PublishRecipeRequest,
  ) {
    return this.recipesService.publishRecipe(requireTenant(req), parseRecipeId(rawId), body);
  }
}
