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
  approveCorrectionRequestSchema,
  createCorrectionRequestSchema,
  ERROR_CODES,
  idStringSchema,
  type ApproveCorrectionRequest,
  type CreateCorrectionRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { CorrectionsService } from "./corrections.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("correction-requests")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class CorrectionsController {
  constructor(private readonly correctionsService: CorrectionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async listRequests(@Req() req: AuthenticatedRequest) {
    const items = await this.correctionsService.listRequests(requireTenant(req));
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.CORRECTION_WRITE)
  async createRequest(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createCorrectionRequestSchema)) body: CreateCorrectionRequest,
  ) {
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.correctionsService.createRequest(requireTenant(req), body, reqWithId.requestId);
  }

  @Post(":id/approve")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.CORRECTION_APPROVE)
  async approveRequest(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(approveCorrectionRequestSchema)) body: ApproveCorrectionRequest,
  ) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID permintaan koreksi tidak valid.");
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Header Idempotency-Key wajib diisi.",
      );
    }

    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.correctionsService.approveRequest(
      requireTenant(req),
      BigInt(parsedId.data),
      idempotencyKey.trim(),
      body,
      reqWithId.requestId,
    );
  }
}
