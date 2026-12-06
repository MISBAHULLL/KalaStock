import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ERROR_CODES,
  idStringSchema,
  investigateAnomalySchema,
  listAnomaliesQuerySchema,
  type InvestigateAnomalyRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AnomaliesService } from "./anomalies.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("anomalies")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class AnomaliesController {
  constructor(private readonly anomaliesService: AnomaliesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async listAnomalies(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const parsed = listAnomaliesQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Filter query anomali tidak valid.");
    }
    const items = await this.anomaliesService.listAnomalies(requireTenant(req), parsed.data);
    return { items };
  }

  @Patch(":id/investigate")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.INVENTORY_WRITE)
  async investigateAnomaly(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(investigateAnomalySchema)) body: InvestigateAnomalyRequest,
  ) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID anomali tidak valid.");
    }
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.anomaliesService.investigateAnomaly(
      requireTenant(req),
      BigInt(parsedId.data),
      body,
      reqWithId.requestId,
    );
  }
}
