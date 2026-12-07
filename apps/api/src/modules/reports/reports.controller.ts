import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  costSimulatorRequestSchema,
  ERROR_CODES,
  exportCsvReportQuerySchema,
  inventoryReportQuerySchema,
  profitabilityReportQuerySchema,
  type CostSimulatorRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { ReportsService } from "./reports.service";

interface CsvHttpResponse {
  setHeader(name: string, value: string): unknown;
  status(code: number): { send(body: string): unknown };
}

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("reports")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get("profitability")
  @RequirePermissions(PERMISSIONS.COST_READ)
  async getProfitability(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const parsed = profitabilityReportQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Parameter laporan profitabilitas tidak valid.",
      );
    }
    return this.reportsService.getProfitabilityReport(requireTenant(req), parsed.data);
  }

  @Get("inventory")
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async getInventory(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const parsed = inventoryReportQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Parameter laporan persediaan tidak valid.",
      );
    }
    return this.reportsService.getInventoryReport(requireTenant(req), parsed.data);
  }

  @Get("export")
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async exportCsv(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
    @Res() res: CsvHttpResponse,
  ) {
    const parsed = exportCsvReportQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Parameter ekspor CSV laporan tidak valid.",
      );
    }
    const result = await this.reportsService.exportCsvReport(requireTenant(req), parsed.data);
    res.setHeader("Content-Type", result.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    res.status(200).send(result.csv);
  }
}

@Controller("cost-simulator")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class CostSimulatorController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.COST_READ)
  async simulate(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(costSimulatorRequestSchema)) body: CostSimulatorRequest,
  ) {
    return this.reportsService.simulateCost(requireTenant(req), body);
  }
}
