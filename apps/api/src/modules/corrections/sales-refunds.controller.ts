import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  createSalesRefundSchema,
  ERROR_CODES,
  idStringSchema,
  type CreateSalesRefundRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { SalesRefundsService } from "./sales-refunds.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseOrderId(raw: string): bigint {
  const parsed = idStringSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID transaksi penjualan tidak valid.");
  }
  return BigInt(parsed.data);
}

@Controller("sales-orders/:orderId/refunds")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class SalesRefundsController {
  constructor(private readonly refundsService: SalesRefundsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SALES_READ)
  async listRefunds(@Req() req: AuthenticatedRequest, @Param("orderId") rawOrderId: string) {
    const items = await this.refundsService.listRefunds(
      requireTenant(req),
      parseOrderId(rawOrderId),
    );
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.CORRECTION_WRITE)
  async postRefund(
    @Req() req: AuthenticatedRequest,
    @Param("orderId") rawOrderId: string,
    @Body(new ZodValidationPipe(createSalesRefundSchema)) body: CreateSalesRefundRequest,
  ) {
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.refundsService.postRefund(
      requireTenant(req),
      parseOrderId(rawOrderId),
      body,
      reqWithId.requestId,
    );
  }
}
