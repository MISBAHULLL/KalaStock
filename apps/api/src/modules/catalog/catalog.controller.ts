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
  createCostReferenceSchema,
  createItemSchema,
  createUnitConversionSchema,
  ERROR_CODES,
  idStringSchema,
  updateItemSchema,
  type CreateCostReferenceRequest,
  type CreateItemRequest,
  type CreateUnitConversionRequest,
  type UpdateItemRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CatalogService } from "./catalog.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseEntityId(rawId: string): bigint {
  const parsed = idStringSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID item tidak valid.");
  }
  return BigInt(parsed.data);
}

@Controller("items")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CATALOG_READ)
  async listItems(
    @Req() req: AuthenticatedRequest,
    @Query("search") search?: string,
    @Query("isActive") isActive?: string,
  ) {
    const tenant = requireTenant(req);
    const filters: { search?: string; isActive?: boolean } = {};
    if (search) filters.search = search;
    if (isActive === "true") filters.isActive = true;
    if (isActive === "false") filters.isActive = false;

    const items = await this.catalogService.listItems(tenant, filters);
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  async createItem(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createItemSchema)) body: CreateItemRequest,
  ) {
    return this.catalogService.createItem(requireTenant(req), body);
  }

  @Patch(":id")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  async updateItem(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(updateItemSchema)) body: UpdateItemRequest,
  ) {
    return this.catalogService.updateItem(requireTenant(req), parseEntityId(rawId), body);
  }

  @Post(":id/conversions")
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.CATALOG_WRITE)
  async createUnitConversion(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(createUnitConversionSchema)) body: CreateUnitConversionRequest,
  ) {
    return this.catalogService.createUnitConversion(
      requireTenant(req),
      parseEntityId(rawId),
      body,
    );
  }

  @Post(":id/cost-references")
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.COST_ADJUST)
  async setCostReference(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(createCostReferenceSchema)) body: CreateCostReferenceRequest,
  ) {
    return this.catalogService.setCostReference(requireTenant(req), parseEntityId(rawId), body);
  }
}
