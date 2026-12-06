import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ERROR_CODES,
  type ApproveStockCountRequest,
  type CreateStockCountRequest,
  type SubmitStockCountLinesRequest,
} from "@kalastock/contracts";
import { PERMISSIONS, redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import {
  planStockCountAdjustments,
  type StockCountPlanInputItem,
  type StockCountVariancePreview,
} from "./reconciliation.helpers";

export interface StockCountItemView {
  readonly id: string;
  readonly itemId: string;
  readonly baselineQty: string;
  readonly baselineVersion: string;
  readonly physicalQty: string | null;
  readonly reason: string | null;
  readonly approvedUnitCost?: string | null;
}

export interface StockCountView {
  readonly id: string;
  readonly status: string;
  readonly approvedBy: string | null;
  readonly approvedSnapshotHash: string | null;
  readonly inventoryTransactionId: string | null;
  readonly createdAt: string;
  readonly items: readonly StockCountItemView[];
}

export interface ApproveStockCountResult {
  readonly session: StockCountView;
  readonly previews: readonly StockCountVariancePreview[];
  readonly posting: PostInventoryResult | null;
}

@Injectable()
export class StockCountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
  ) {}

  /**
   * Creates a Stock Opname session capturing exact `baselineQty` and `baselineVersion` (FR-COUNT-001..003).
   */
  async createSession(
    tenant: TenantContext,
    input: CreateStockCountRequest,
  ): Promise<StockCountView> {
    const uniqueIds = Array.from(new Set(input.itemIds.map((id) => BigInt(id)))).sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    );

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const validStocked = await tx.item.findMany({
        where: { id: { in: uniqueIds }, isActive: true, fulfillmentMode: "STOCKED" },
        select: { id: true },
      });
      if (validStocked.length !== uniqueIds.length) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Semua item opname harus aktif dan bertipe STOCKED.",
        );
      }

      // Ensure balance rows exist before snapshotting baselines
      for (const itemId of uniqueIds) {
        await tx.$executeRaw`
          INSERT INTO outlet_item_stocks (
            organization_id, outlet_id, item_id, current_qty, signed_book_value, version, reorder_point_qty
          )
          VALUES (
            ${tenant.organizationId}, ${tenant.outletId}, ${itemId}, 0, 0, 0, 0
          )
          ON CONFLICT (outlet_id, item_id) DO NOTHING
        `;
      }

      const stocks = await tx.outletItemStock.findMany({
        where: { outletId: tenant.outletId, itemId: { in: uniqueIds } },
        select: { itemId: true, currentQty: true, version: true },
      });
      const stockByItem = new Map(stocks.map((s) => [s.itemId, s]));

      const header = await tx.stockCount.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          status: "DRAFT",
        },
      });

      await tx.stockCountItem.createMany({
        data: uniqueIds.map((itemId) => {
          const st = stockByItem.get(itemId)!;
          return {
            organizationId: tenant.organizationId,
            stockCountId: header.id,
            itemId,
            baselineQty: st.currentQty.toFixed(6),
            baselineVersion: st.version,
          };
        }),
      });

      return tx.stockCount.findUniqueOrThrow({
        where: { id: header.id },
        include: { items: { orderBy: { itemId: "asc" } } },
      });
    });

    return this.toView(created, tenant);
  }

  /**
   * Submits physical counts ("0" valid, blank invalid per T27) onto a DRAFT opname session.
   */
  async submitCounts(
    tenant: TenantContext,
    countId: bigint,
    input: SubmitStockCountLinesRequest,
  ): Promise<StockCountView> {
    const updated = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const session = await tx.stockCount.findUnique({
        where: { id: countId },
        include: { items: true },
      });
      if (!session || session.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
      }
      if (session.status !== "DRAFT") {
        throw new DomainException(
          ERROR_CODES.TRANSACTION_IMMUTABLE,
          "Sesi opname yang sudah disetujui bersifat immutable.",
        );
      }

      const itemRowByItemId = new Map(session.items.map((row) => [row.itemId, row]));
      for (const submission of input.items) {
        const target = itemRowByItemId.get(BigInt(submission.itemId));
        if (!target) {
          throw new DomainException(
            ERROR_CODES.VALIDATION_ERROR,
            `Item ${submission.itemId} tidak termasuk dalam sesi opname ini.`,
          );
        }

        await tx.stockCountItem.update({
          where: { id: target.id },
          data: {
            physicalQty: submission.physicalQty,
            reason: submission.reason ?? null,
            approvedUnitCost: submission.approvedUnitCost ?? null,
          },
        });
      }

      return tx.stockCount.findUniqueOrThrow({
        where: { id: countId },
        include: { items: { orderBy: { itemId: "asc" } } },
      });
    });

    return this.toView(updated, tenant);
  }

  /**
   * Approves and posts a Stock Opname session atomically (FR-COUNT-008..011, T26, T27, T36):
   * - Requires `correction.approve` permission (T36)
   * - Rejects blank physical counts (T27) and missing cost basis on positive variances
   * - Enforces locked `baselineVersion === currentVersion` check (T27 -> 409 STOCK_COUNT_CONFLICT)
   * - Automatically settles negative stock deficits when positive adjustment occurs (FR-COUNT-011)
   */
  async approveAndPost(
    tenant: TenantContext,
    countId: bigint,
    idempotencyKey: string,
    input: ApproveStockCountRequest,
    correlationId: string = randomUUID(),
  ): Promise<ApproveStockCountResult> {
    if (!tenant.permissions.has(PERMISSIONS.CORRECTION_APPROVE)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin correction.approve diperlukan untuk menyetujui stock opname (T36).",
      );
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    const loaded = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const session = await tx.stockCount.findUnique({
        where: { id: countId },
        include: { items: { orderBy: { itemId: "asc" } } },
      });
      if (!session || session.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
      }

      const itemIds = session.items.map((i) => i.itemId);
      const stocks = await tx.outletItemStock.findMany({
        where: { outletId: tenant.outletId, itemId: { in: itemIds } },
        select: { itemId: true, avgUnitCost: true, lastKnownCost: true },
      });

      return { session, stocks };
    });

    if (loaded.session.status !== "DRAFT") {
      throw new DomainException(
        ERROR_CODES.TRANSACTION_IMMUTABLE,
        "Sesi stock opname sudah diposting sebelumnya.",
      );
    }

    const stockCostByItem = new Map(loaded.stocks.map((s) => [s.itemId, s]));
    const planInputs: StockCountPlanInputItem[] = loaded.session.items.map((row) => {
      const st = stockCostByItem.get(row.itemId);
      return {
        itemId: row.itemId,
        baselineQty: row.baselineQty.toFixed(6),
        baselineVersion: row.baselineVersion,
        physicalQty: row.physicalQty !== null ? row.physicalQty.toFixed(6) : null,
        approvedUnitCost: row.approvedUnitCost !== null ? row.approvedUnitCost.toFixed(10) : null,
        currentAvgUnitCost: st?.avgUnitCost ? st.avgUnitCost.toFixed(10) : null,
        lastKnownCost: st?.lastKnownCost ? st.lastKnownCost.toFixed(10) : null,
      };
    });

    const plan = planStockCountAdjustments(planInputs);
    const effectiveAt = new Date(input.effectiveAt);

    // Case A: Zero variance across all items (e.g., T26 after waste) -> verify versions under lock, NO ledger movement!
    if (plan.postingLines.length === 0) {
      const finalized = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
        const lockedIds = Array.from(plan.expectedVersions.keys()).sort((a, b) =>
          a < b ? -1 : a > b ? 1 : 0,
        );
        const lockedRows = await tx.$queryRaw<Array<{ item_id: bigint; version: bigint }>>`
          SELECT item_id, version
          FROM outlet_item_stocks
          WHERE organization_id = ${tenant.organizationId}
            AND outlet_id = ${tenant.outletId}
            AND item_id IN (${Prisma.join(lockedIds)})
          ORDER BY outlet_id ASC, item_id ASC
          FOR UPDATE
        `;
        const versionByItem = new Map(lockedRows.map((r) => [r.item_id, BigInt(r.version)]));
        for (const [itemId, expectedVer] of plan.expectedVersions.entries()) {
          if (versionByItem.get(itemId) !== expectedVer) {
            throw new DomainException(
              ERROR_CODES.STOCK_COUNT_CONFLICT,
              `Saldo item ${itemId.toString()} berubah sejak baseline opname dibuat; harap lakukan recount (T27).`,
            );
          }
        }

        const updated = await tx.stockCount.updateMany({
          where: { id: countId, status: "DRAFT" },
          data: {
            status: "POSTED",
            approvedBy: tenant.userId,
            approvedSnapshotHash: plan.snapshotHash,
            inventoryTransactionId: null,
          },
        });
        if (updated.count !== 1) {
          throw new DomainException(
            ERROR_CODES.TRANSACTION_IMMUTABLE,
            "Sesi opname sudah disetujui sebelumnya.",
          );
        }

        await tx.auditLog.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            actorId: tenant.userId,
            action: "STOCK_COUNT_APPROVED",
            entityType: "stock_count",
            entityId: countId,
            previousState: { status: "DRAFT" } as Prisma.InputJsonValue,
            newState: {
              status: "POSTED",
              snapshotHash: plan.snapshotHash,
              adjustmentsCount: 0,
            } as Prisma.InputJsonValue,
            reason: input.reason,
            correlationId,
          },
        });

        return tx.stockCount.findUniqueOrThrow({
          where: { id: countId },
          include: { items: { orderBy: { itemId: "asc" } } },
        });
      });

      return {
        session: this.toView(finalized, tenant),
        previews: plan.previews,
        posting: null,
      };
    }

    // Case B: Non-zero variances -> atomic posting via InventoryDomainService with expectedVersions guard!
    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: "STOCK_COUNT_APPROVAL",
      idempotencyKey: idempotencyKey.trim(),
      effectiveAt,
      lines: plan.postingLines,
      expectedVersions: plan.expectedVersions,
      beforeCommitHook: async (tx, inventoryTransactionId) => {
        const updated = await tx.stockCount.updateMany({
          where: { id: countId, status: "DRAFT" },
          data: {
            status: "POSTED",
            approvedBy: tenant.userId,
            approvedSnapshotHash: plan.snapshotHash,
            inventoryTransactionId,
          },
        });
        if (updated.count !== 1) {
          throw new DomainException(
            ERROR_CODES.TRANSACTION_IMMUTABLE,
            "Sesi stock opname sudah diposting sebelumnya.",
          );
        }

        await tx.auditLog.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            actorId: tenant.userId,
            action: "STOCK_COUNT_APPROVED",
            entityType: "stock_count",
            entityId: countId,
            previousState: { status: "DRAFT" } as Prisma.InputJsonValue,
            newState: {
              status: "POSTED",
              snapshotHash: plan.snapshotHash,
              inventoryTransactionId: inventoryTransactionId.toString(),
              adjustmentsCount: plan.postingLines.length,
            } as Prisma.InputJsonValue,
            reason: input.reason,
            correlationId,
          },
        });
      },
    });

    const refreshed = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.stockCount.findUniqueOrThrow({
        where: { id: countId },
        include: { items: { orderBy: { itemId: "asc" } } },
      }),
    );

    return {
      session: this.toView(refreshed, tenant),
      previews: plan.previews,
      posting,
    };
  }

  async getSession(tenant: TenantContext, countId: bigint): Promise<StockCountView> {
    const row = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.stockCount.findUnique({
        where: { id: countId },
        include: { items: { orderBy: { itemId: "asc" } } },
      }),
    );
    if (!row || row.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
    }
    return this.toView(row, tenant);
  }

  private toView(
    row: {
      id: bigint;
      status: string;
      approvedBy: bigint | null;
      approvedSnapshotHash: string | null;
      inventoryTransactionId: bigint | null;
      createdAt: Date;
      items: {
        id: bigint;
        itemId: bigint;
        baselineQty: { toFixed(dp: number): string };
        baselineVersion: bigint;
        physicalQty: { toFixed(dp: number): string } | null;
        reason: string | null;
        approvedUnitCost: { toFixed(dp: number): string } | null;
      }[];
    },
    tenant: TenantContext,
  ): StockCountView {
    return {
      id: row.id.toString(),
      status: row.status,
      approvedBy: row.approvedBy ? row.approvedBy.toString() : null,
      approvedSnapshotHash: row.approvedSnapshotHash,
      inventoryTransactionId: row.inventoryTransactionId
        ? row.inventoryTransactionId.toString()
        : null,
      createdAt: row.createdAt.toISOString(),
      items: row.items.map((item) =>
        redactCostFields(
          {
            id: item.id.toString(),
            itemId: item.itemId.toString(),
            baselineQty: item.baselineQty.toFixed(6),
            baselineVersion: item.baselineVersion.toString(),
            physicalQty: item.physicalQty !== null ? item.physicalQty.toFixed(6) : null,
            reason: item.reason,
            approvedUnitCost:
              item.approvedUnitCost !== null ? item.approvedUnitCost.toFixed(10) : null,
          },
          tenant.permissions,
          ["approvedUnitCost"],
        ) as unknown as StockCountItemView,
      ),
    };
  }
}
