import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ERROR_CODES,
  type InvestigateAnomalyRequest,
  type ListAnomaliesQuery,
} from "@kalastock/contracts";
import { PERMISSIONS, redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  assertValidAnomalyTransition,
  deriveAnomalyAggregateStatuses,
  type AnomalyCostAggregateStatus,
  type DeficitAggregateStatus,
} from "./anomalies.helpers";

export interface AnomalySettlementHistoryView {
  readonly id: string;
  readonly receiptMovementId: string;
  readonly qty: string;
  readonly receiptValue?: string;
  readonly provisionalValue?: string;
  readonly costAdjustmentAmount?: string | null;
  readonly postedAt: string;
}

export interface AnomalyDeficitView {
  readonly id: string;
  readonly salesItemConsumptionId: string;
  readonly originalQty: string;
  readonly remainingQty: string;
  readonly provisionalUnitCost?: string | null;
  readonly remainingProvisionalValue?: string;
  readonly sequence: string;
  readonly status: string;
  readonly settlements: readonly AnomalySettlementHistoryView[];
}

export interface StockAnomalyView {
  readonly id: string;
  readonly itemId: string;
  readonly itemSku: string;
  readonly itemName: string;
  readonly baseUnit: string;
  readonly deficitStatus: DeficitAggregateStatus;
  readonly costStatus: AnomalyCostAggregateStatus;
  readonly investigationStatus: string;
  readonly reason: string | null;
  readonly resolvedAt: string | null;
  readonly resolvedBy: string | null;
  readonly createdAt: string;
  readonly deficits: readonly AnomalyDeficitView[];
}

@Injectable()
export class AnomaliesService {
  constructor(private readonly prisma: PrismaService) {}

  async listAnomalies(
    tenant: TenantContext,
    filters: ListAnomaliesQuery = {},
  ): Promise<readonly StockAnomalyView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.stockAnomaly.findMany({
        where: {
          outletId: tenant.outletId,
          ...(filters.investigationStatus
            ? { investigationStatus: filters.investigationStatus }
            : {}),
          ...(filters.itemId ? { itemId: BigInt(filters.itemId) } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          item: { select: { sku: true, name: true, baseUnit: true } },
          deficits: {
            orderBy: [{ sequence: "asc" }, { id: "asc" }],
            include: {
              salesItemConsumption: { select: { costStatus: true } },
              settlements: {
                orderBy: { id: "asc" },
                include: { costAdjustments: { select: { amount: true } } },
              },
            },
          },
        },
      }),
    );

    return rows.map((row) => this.toView(row, tenant));
  }

  async investigateAnomaly(
    tenant: TenantContext,
    anomalyId: bigint,
    input: InvestigateAnomalyRequest,
    correlationId: string = randomUUID(),
  ): Promise<StockAnomalyView> {
    const updated = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const existing = await tx.stockAnomaly.findUnique({
        where: { id: anomalyId },
      });

      if (!existing || existing.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Record anomali stok tidak ditemukan.");
      }

      assertValidAnomalyTransition(existing.investigationStatus, input.investigationStatus);

      const isResolving = input.investigationStatus === "RESOLVED";
      const resolvedAt = isResolving ? new Date() : existing.resolvedAt;
      const resolvedBy = isResolving ? tenant.userId : existing.resolvedBy;

      const nextRow = await tx.stockAnomaly.update({
        where: { id: anomalyId },
        data: {
          investigationStatus: input.investigationStatus,
          reason: input.reason,
          resolvedAt,
          resolvedBy,
        },
        include: {
          item: { select: { sku: true, name: true, baseUnit: true } },
          deficits: {
            orderBy: [{ sequence: "asc" }, { id: "asc" }],
            include: {
              salesItemConsumption: { select: { costStatus: true } },
              settlements: {
                orderBy: { id: "asc" },
                include: { costAdjustments: { select: { amount: true } } },
              },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          actorId: tenant.userId,
          action: isResolving ? "ANOMALY_RESOLVED" : "ANOMALY_INVESTIGATED",
          entityType: "stock_anomaly",
          entityId: anomalyId,
          previousState: {
            investigationStatus: existing.investigationStatus,
            reason: existing.reason,
          } as Prisma.InputJsonValue,
          newState: {
            investigationStatus: nextRow.investigationStatus,
            reason: nextRow.reason,
            resolvedAt: nextRow.resolvedAt ? nextRow.resolvedAt.toISOString() : null,
          } as Prisma.InputJsonValue,
          reason: input.reason,
          correlationId,
        },
      });

      return nextRow;
    });

    return this.toView(updated, tenant);
  }

  private toView(
    row: {
      id: bigint;
      itemId: bigint;
      investigationStatus: string;
      reason: string | null;
      resolvedAt: Date | null;
      resolvedBy: bigint | null;
      createdAt: Date;
      item: { sku: string; name: string; baseUnit: string };
      deficits: {
        id: bigint;
        salesItemConsumptionId: bigint;
        originalQty: { toFixed(dp: number): string };
        remainingQty: { toFixed(dp: number): string };
        provisionalUnitCost: { toFixed(dp: number): string } | null;
        remainingProvisionalValue: { toFixed(dp: number): string };
        sequence: bigint;
        status: string;
        salesItemConsumption: { costStatus: string };
        settlements: {
          id: bigint;
          receiptMovementId: bigint;
          qty: { toFixed(dp: number): string };
          receiptValue: { toFixed(dp: number): string };
          provisionalValue: { toFixed(dp: number): string };
          postedAt: Date;
          costAdjustments: { amount: { toFixed(dp: number): string } }[];
        }[];
      }[];
    },
    tenant: TenantContext,
  ): StockAnomalyView {
    const { deficitStatus, costStatus } = deriveAnomalyAggregateStatuses(
      row.deficits.map((d) => ({
        status: d.status,
        consumptionCostStatus: d.salesItemConsumption.costStatus,
      })),
    );

    const canReadCost = tenant.permissions.has(PERMISSIONS.COST_READ);

    return {
      id: row.id.toString(),
      itemId: row.itemId.toString(),
      itemSku: row.item.sku,
      itemName: row.item.name,
      baseUnit: row.item.baseUnit,
      deficitStatus,
      costStatus,
      investigationStatus: row.investigationStatus,
      reason: row.reason,
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      resolvedBy: row.resolvedBy ? row.resolvedBy.toString() : null,
      createdAt: row.createdAt.toISOString(),
      deficits: row.deficits.map((d) => {
        const mappedSettlements = d.settlements.map((s) => {
          const adjAmount = s.costAdjustments[0] ? s.costAdjustments[0].amount.toFixed(6) : null;
          return redactCostFields(
            {
              id: s.id.toString(),
              receiptMovementId: s.receiptMovementId.toString(),
              qty: s.qty.toFixed(6),
              receiptValue: s.receiptValue.toFixed(6),
              provisionalValue: s.provisionalValue.toFixed(6),
              ...(canReadCost ? { costAdjustmentAmount: adjAmount } : {}),
              postedAt: s.postedAt.toISOString(),
            },
            tenant.permissions,
            ["receiptValue", "provisionalValue"],
          ) as unknown as AnomalySettlementHistoryView;
        });

        return redactCostFields(
          {
            id: d.id.toString(),
            salesItemConsumptionId: d.salesItemConsumptionId.toString(),
            originalQty: d.originalQty.toFixed(6),
            remainingQty: d.remainingQty.toFixed(6),
            provisionalUnitCost: d.provisionalUnitCost
              ? d.provisionalUnitCost.toFixed(10)
              : null,
            remainingProvisionalValue: d.remainingProvisionalValue.toFixed(6),
            sequence: d.sequence.toString(),
            status: d.status,
            settlements: mappedSettlements,
          },
          tenant.permissions,
          ["provisionalUnitCost", "remainingProvisionalValue"],
        ) as unknown as AnomalyDeficitView;
      }),
    };
  }
}
