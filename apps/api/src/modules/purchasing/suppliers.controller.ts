import { Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from "@nestjs/common";
import {
  createSupplierSchema,
  ERROR_CODES,
  type CreateSupplierRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { SuppliersService } from "./suppliers.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("suppliers")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PURCHASE_READ)
  async listSuppliers(@Req() req: AuthenticatedRequest, @Query("search") search?: string) {
    const items = await this.suppliersService.listSuppliers(requireTenant(req), search);
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.PURCHASE_WRITE)
  async createSupplier(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createSupplierSchema)) body: CreateSupplierRequest,
  ) {
    return this.suppliersService.createSupplier(requireTenant(req), body);
  }
}
