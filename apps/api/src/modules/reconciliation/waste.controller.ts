import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  createWasteRecordSchema,
  ERROR_CODES,
  type CreateWasteRecordRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { WasteService } from "./waste.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("waste-records")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class WasteController {
  constructor(private readonly wasteService: WasteService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async listWasteRecords(@Req() req: AuthenticatedRequest) {
    const items = await this.wasteService.listWasteRecords(requireTenant(req));
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.INVENTORY_POST)
  async postWasteRecord(
    @Req() req: AuthenticatedRequest,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(createWasteRecordSchema)) body: CreateWasteRecordRequest,
  ) {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Header Idempotency-Key wajib diisi.",
      );
    }
    return this.wasteService.postWasteRecord(requireTenant(req), idempotencyKey.trim(), body);
  }
}
