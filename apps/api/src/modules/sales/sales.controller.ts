import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ERROR_CODES,
  idStringSchema,
  postManualSaleSchema,
  type PostManualSaleRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { SalesService } from "./sales.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("sales-orders")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SALES_READ)
  async listSalesOrders(@Req() req: AuthenticatedRequest) {
    const items = await this.salesService.listSalesOrders(requireTenant(req));
    return { items };
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.SALES_READ)
  async getSalesOrder(@Req() req: AuthenticatedRequest, @Param("id") rawId: string) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID transaksi penjualan tidak valid.");
    }
    return this.salesService.getSalesOrderById(requireTenant(req), BigInt(parsedId.data));
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.SALES_POST)
  async postManualSale(
    @Req() req: AuthenticatedRequest,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(postManualSaleSchema)) body: PostManualSaleRequest,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Header Idempotency-Key wajib diisi.",
      );
    }
    return this.salesService.postManualSale(requireTenant(req), idempotencyKey.trim(), body);
  }
}
