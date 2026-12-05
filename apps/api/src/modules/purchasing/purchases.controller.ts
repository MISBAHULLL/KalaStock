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
  createPurchaseDraftSchema,
  ERROR_CODES,
  idStringSchema,
  type CreatePurchaseDraftRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { PurchasesService } from "./purchases.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("purchases")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PURCHASE_READ)
  async listPurchases(@Req() req: AuthenticatedRequest) {
    const items = await this.purchasesService.listPurchases(requireTenant(req));
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.PURCHASE_WRITE)
  async createDraft(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createPurchaseDraftSchema)) body: CreatePurchaseDraftRequest,
  ) {
    return this.purchasesService.createDraft(requireTenant(req), body);
  }

  @Post(":id/post")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PURCHASE_POST)
  async postReceipt(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
  ) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID pembelian tidak valid.");
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    return this.purchasesService.postReceipt(
      requireTenant(req),
      BigInt(parsedId.data),
      idempotencyKey.trim(),
    );
  }
}
