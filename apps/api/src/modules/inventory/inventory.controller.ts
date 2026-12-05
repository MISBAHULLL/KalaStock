import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common";
import { cursorPageQuerySchema, ERROR_CODES, idStringSchema } from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { InventoryQueryService } from "./inventory-query.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

function parseOptionalBigInt(raw: string | undefined, fieldName: string): bigint | undefined {
  if (!raw) return undefined;
  const parsed = idStringSchema.safeParse(raw);
  if (!parsed.success) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, `Parameter ${fieldName} tidak valid.`);
  }
  return BigInt(parsed.data);
}

@Controller("inventory")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly inventoryQueryService: InventoryQueryService) {}

  @Get("balances")
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async listBalances(
    @Req() req: AuthenticatedRequest,
    @Query("cursor") rawCursor?: string,
    @Query("limit") rawLimit?: string,
  ) {
    const pageQuery = cursorPageQuerySchema.safeParse({
      cursor: rawCursor,
      limit: rawLimit,
    });
    if (!pageQuery.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Parameter pagination tidak valid.");
    }

    const cursor = parseOptionalBigInt(pageQuery.data.cursor, "cursor");
    return this.inventoryQueryService.listBalances(requireTenant(req), {
      ...(cursor !== undefined ? { cursor } : {}),
      limit: pageQuery.data.limit,
    });
  }

  @Get("movements")
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async listMovements(
    @Req() req: AuthenticatedRequest,
    @Query("itemId") rawItemId?: string,
    @Query("cursor") rawCursor?: string,
    @Query("limit") rawLimit?: string,
  ) {
    const pageQuery = cursorPageQuerySchema.safeParse({
      cursor: rawCursor,
      limit: rawLimit,
    });
    if (!pageQuery.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Parameter pagination tidak valid.");
    }

    const itemId = parseOptionalBigInt(rawItemId, "itemId");
    const cursor = parseOptionalBigInt(pageQuery.data.cursor, "cursor");
    return this.inventoryQueryService.listMovements(requireTenant(req), {
      ...(itemId !== undefined ? { itemId } : {}),
      ...(cursor !== undefined ? { cursor } : {}),
      limit: pageQuery.data.limit,
    });
  }

  @Get("reconciliation")
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  async reconcile(@Req() req: AuthenticatedRequest) {
    return this.inventoryQueryService.reconcileOutletLedger(requireTenant(req));
  }
}
