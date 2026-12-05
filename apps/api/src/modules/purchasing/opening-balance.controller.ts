import { Body, Controller, Headers, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import {
  ERROR_CODES,
  postOpeningBalanceSchema,
  type PostOpeningBalanceRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { OpeningBalanceService } from "./opening-balance.service";

@Controller("opening-balances")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class OpeningBalanceController {
  constructor(private readonly openingBalanceService: OpeningBalanceService) {}

  @Post("post")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.INVENTORY_POST)
  async postOpeningBalance(
    @Req() req: AuthenticatedRequest,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(postOpeningBalanceSchema)) body: PostOpeningBalanceRequest,
  ) {
    if (!req.tenantContext) {
      throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    return this.openingBalanceService.postOpeningBalance(
      req.tenantContext,
      idempotencyKey.trim(),
      body,
    );
  }
}
