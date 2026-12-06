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
  createProductionBatchSchema,
  ERROR_CODES,
  idStringSchema,
  postProductionBatchSchema,
  type CreateProductionBatchRequest,
  type PostProductionBatchRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { ProductionService } from "./production.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("production-batches")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PRODUCTION_READ)
  async listBatches(@Req() req: AuthenticatedRequest) {
    const items = await this.productionService.listBatches(requireTenant(req));
    return { items };
  }

  @Post()
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.PRODUCTION_WRITE)
  async createDraft(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createProductionBatchSchema)) body: CreateProductionBatchRequest,
  ) {
    return this.productionService.createDraft(requireTenant(req), body);
  }

  @Post(":id/post")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PRODUCTION_POST)
  async postBatch(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(postProductionBatchSchema)) body: PostProductionBatchRequest,
  ) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID batch produksi tidak valid.");
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Header Idempotency-Key wajib diisi.",
      );
    }

    return this.productionService.postBatch(
      requireTenant(req),
      BigInt(parsedId.data),
      idempotencyKey.trim(),
      body,
    );
  }
}
