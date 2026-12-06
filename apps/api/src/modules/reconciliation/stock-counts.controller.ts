import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  approveStockCountSchema,
  createStockCountSchema,
  ERROR_CODES,
  idStringSchema,
  submitStockCountLinesSchema,
  type ApproveStockCountRequest,
  type CreateStockCountRequest,
  type SubmitStockCountLinesRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { StockCountsService } from "./stock-counts.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseCountId(raw: string): bigint {
  const parsed = idStringSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID sesi stock opname tidak valid.");
  }
  return BigInt(parsed.data);
}

@Controller("stock-counts")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class StockCountsController {
  constructor(private readonly stockCountsService: StockCountsService) {}

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.INVENTORY_WRITE)
  async createSession(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createStockCountSchema)) body: CreateStockCountRequest,
  ) {
    return this.stockCountsService.createSession(requireTenant(req), body);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async getSession(@Req() req: AuthenticatedRequest, @Param("id") rawId: string) {
    return this.stockCountsService.getSession(requireTenant(req), parseCountId(rawId));
  }

  @Patch(":id/counts")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.INVENTORY_WRITE)
  async submitCounts(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(submitStockCountLinesSchema)) body: SubmitStockCountLinesRequest,
  ) {
    return this.stockCountsService.submitCounts(requireTenant(req), parseCountId(rawId), body);
  }

  @Post(":id/approve")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.CORRECTION_APPROVE)
  async approveAndPost(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(approveStockCountSchema)) body: ApproveStockCountRequest,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Header Idempotency-Key wajib diisi.",
      );
    }
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.stockCountsService.approveAndPost(
      requireTenant(req),
      parseCountId(rawId),
      idempotencyKey.trim(),
      body,
      reqWithId.requestId,
    );
  }
}
