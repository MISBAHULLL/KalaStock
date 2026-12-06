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
  ERROR_CODES,
  idStringSchema,
  stageCsvImportSchema,
  upsertPosMenuMappingSchema,
  type StageCsvImportRequest,
  type UpsertPosMenuMappingRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { ImportsService } from "./imports.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseBatchId(raw: string): bigint {
  const parsed = idStringSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID batch impor tidak valid.");
  }
  return BigInt(parsed.data);
}

@Controller("imports")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Get("mappings")
  @RequirePermissions(PERMISSIONS.SALES_IMPORT)
  async listMappings(@Req() req: AuthenticatedRequest) {
    const items = await this.importsService.listPosMenuMappings(requireTenant(req));
    return { items };
  }

  @Post("mappings")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.MAPPING_WRITE)
  async upsertMapping(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(upsertPosMenuMappingSchema)) body: UpsertPosMenuMappingRequest,
  ) {
    return this.importsService.upsertPosMenuMapping(requireTenant(req), body);
  }

  @Post("batches")
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.SALES_IMPORT)
  async stageCsvImport(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(stageCsvImportSchema)) body: StageCsvImportRequest,
  ) {
    return this.importsService.stageCsvImport(requireTenant(req), body);
  }

  @Post("batches/:id/process")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.SALES_IMPORT, PERMISSIONS.SALES_POST)
  async processImportBatch(@Req() req: AuthenticatedRequest, @Param("id") rawId: string) {
    return this.importsService.processImportBatch(requireTenant(req), parseBatchId(rawId));
  }

  @Get("batches/:id")
  @RequirePermissions(PERMISSIONS.SALES_IMPORT)
  async getImportBatch(@Req() req: AuthenticatedRequest, @Param("id") rawId: string) {
    return this.importsService.getImportBatch(requireTenant(req), parseBatchId(rawId));
  }
}
