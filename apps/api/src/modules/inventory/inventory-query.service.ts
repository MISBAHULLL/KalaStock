import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, type CursorPage } from "@kalastock/contracts";
import { redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  detectLedgerDiscrepancies,
  type ReconciliationDiscrepancy,
} from "./inventory-reconciliation";

export interface ReconciliationReport {
  readonly outletId: string;
  readonly checkedItems: number;
  readonly isConsistent: boolean;
  readonly discrepancies: readonly ReconciliationDiscrepancy[];
}

interface LedgerSumRow {
  readonly item_id: bigint;
  readonly sum_qty: Prisma.Decimal;
  readonly sum_value: Prisma.Decimal;
}

@Injectable()
export class InventoryQueryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Read-only ledger reconciliation check (FR-INV-012 / T40).
   * Flags any mismatch between `outlet_item_stocks` and `SUM(stock_movements)` without silent auto-repair.
   */
  async reconcileOutletLedger(tenant: TenantContext): Promise<ReconciliationReport> {
    const { projections, ledgerRows } = await withTenantContext(
      this.prisma,
      tenant.organizationId,
      async (tx) => {
        const stocks = await tx.outletItemStock.findMany({
          where: { outletId: tenant.outletId },
          select: { itemId: true, currentQty: true, signedBookValue: true },
        });

        const sums = await tx.$queryRaw<LedgerSumRow[]>`
          SELECT
            item_id,
            COALESCE(SUM(qty_delta), 0) AS sum_qty,
            COALESCE(SUM(value_delta), 0) AS sum_value
          FROM stock_movements
          WHERE organization_id = ${tenant.organizationId}
            AND outlet_id = ${tenant.outletId}
          GROUP BY item_id
        `;

        return { projections: stocks, ledgerRows: sums };
      },
    );

    const projectionSnapshots = projections.map((p) => ({
      itemId: p.itemId,
      currentQty: p.currentQty.toFixed(6),
      signedBookValue: p.signedBookValue.toFixed(6),
    }));

    const ledgerSnapshots = ledgerRows.map((r) => ({
      itemId: r.item_id,
      sumQtyDelta: r.sum_qty.toFixed(6),
      sumValueDelta: r.sum_value.toFixed(6),
    }));

    const discrepancies = detectLedgerDiscrepancies(projectionSnapshots, ledgerSnapshots);
    const uniqueItemCount = new Set<bigint>([
      ...projectionSnapshots.map((p) => p.itemId),
      ...ledgerSnapshots.map((l) => l.itemId),
    ]).size;

    return {
      outletId: tenant.outletId.toString(),
      checkedItems: uniqueItemCount,
      isConsistent: discrepancies.length === 0,
      discrepancies,
    };
  }

  async listBalances(
    tenant: TenantContext,
    options: { readonly cursor?: bigint; readonly limit?: number } = {},
  ): Promise<CursorPage<Record<string, unknown>>> {
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);

    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.outletItemStock.findMany({
        where: {
          outletId: tenant.outletId,
          ...(options.cursor !== undefined ? { id: { gt: options.cursor } } : {}),
        },
        orderBy: { id: "asc" },
        take: limit + 1,
        include: {
          item: { select: { sku: true, name: true, baseUnit: true } },
        },
      }),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]!.id.toString() : null;

    const items = pageRows.map((row) =>
      redactCostFields(
        {
          id: row.id.toString(),
          itemId: row.itemId.toString(),
          sku: row.item.sku,
          name: row.item.name,
          baseUnit: row.item.baseUnit,
          currentQty: row.currentQty.toFixed(6),
          reorderPointQty: row.reorderPointQty.toFixed(6),
          targetStockQty: row.targetStockQty ? row.targetStockQty.toFixed(6) : null,
          version: row.version.toString(),
          signedBookValue: row.signedBookValue.toFixed(6),
          avgUnitCost: row.avgUnitCost ? row.avgUnitCost.toFixed(10) : null,
          lastKnownCost: row.lastKnownCost ? row.lastKnownCost.toFixed(10) : null,
        },
        tenant.permissions,
        ["signedBookValue", "avgUnitCost", "lastKnownCost"],
      ),
    );

    return { items, nextCursor };
  }

  async listMovements(
    tenant: TenantContext,
    options: { readonly itemId?: bigint; readonly cursor?: bigint; readonly limit?: number } = {},
  ): Promise<CursorPage<Record<string, unknown>>> {
    const limit = Math.min(Math.max(options.limit ?? DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);

    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.stockMovement.findMany({
        where: {
          outletId: tenant.outletId,
          ...(options.itemId !== undefined ? { itemId: options.itemId } : {}),
          ...(options.cursor !== undefined ? { id: { lt: options.cursor } } : {}),
        },
        orderBy: { id: "desc" },
        take: limit + 1,
        include: {
          item: { select: { sku: true, name: true, baseUnit: true } },
        },
      }),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]!.id.toString() : null;

    const items = pageRows.map((row) =>
      redactCostFields(
        {
          id: row.id.toString(),
          itemId: row.itemId.toString(),
          sku: row.item.sku,
          name: row.item.name,
          baseUnit: row.item.baseUnit,
          inventoryTransactionId: row.inventoryTransactionId.toString(),
          movementType: row.movementType,
          qtyDelta: row.qtyDelta.toFixed(6),
          balanceAfter: row.balanceAfter.toFixed(6),
          costStatus: row.costStatus,
          sequence: row.sequence.toString(),
          effectiveAt: row.effectiveAt.toISOString(),
          postedAt: row.postedAt.toISOString(),
          valueDelta: row.valueDelta.toFixed(6),
          valueAfter: row.valueAfter.toFixed(6),
          unitCostSnapshot: row.unitCostSnapshot ? row.unitCostSnapshot.toFixed(10) : null,
        },
        tenant.permissions,
        ["valueDelta", "valueAfter", "unitCostSnapshot"],
      ),
    );

    return { items, nextCursor };
  }
}
