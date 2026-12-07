import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ERROR_CODES,
  type ApproveCorrectionRequest,
  type CreateCorrectionRequest,
} from "@kalastock/contracts";
import { PERMISSIONS } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import {
  computeCorrectionSnapshotHash,
  evaluateReversalSafety,
  type OriginalMovementForReversal,
  type ReversalSafetyAssessment,
} from "./corrections.helpers";

export interface CorrectionRequestView {
  readonly id: string;
  readonly originalTransactionId: string;
  readonly status: string;
  readonly reason: string;
  readonly requestedBy: string;
  readonly approvedBy: string | null;
  readonly approvedSnapshotHash: string | null;
  readonly correctionTransactionId: string | null;
  readonly createdAt: string;
}

export interface CreateCorrectionRequestResult {
  readonly request: CorrectionRequestView;
  readonly isSafe: boolean;
  readonly blockingReasons: readonly string[];
  readonly plannedMovementCount: number;
}

export interface ApproveCorrectionRequestResult {
  readonly request: CorrectionRequestView;
  readonly posting: PostInventoryResult;
}

@Injectable()
export class CorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
  ) {}

  /**
   * Creates a correction request for a posted inventory transaction (FR-ADJ-001..004, T29):
   * - Evaluates downstream settlement & movement impact
   * - Routes unsafe reversals directly to `MANUAL_REVIEW_REQUIRED` with ZERO mutation (T29)
   */
  async createRequest(
    tenant: TenantContext,
    input: CreateCorrectionRequest,
    correlationId: string = randomUUID(),
  ): Promise<CreateCorrectionRequestResult> {
    const originalTxId = BigInt(input.originalTransactionId);
    const safety = await this.assessTransactionSafety(tenant, originalTxId);

    const targetStatus = safety.isSafe ? "PENDING" : "MANUAL_REVIEW_REQUIRED";

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const reqRow = await tx.correctionRequest.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          originalTransactionId: originalTxId,
          status: targetStatus,
          reason: input.reason,
          requestedBy: tenant.userId,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          actorId: tenant.userId,
          action: safety.isSafe
            ? "CORRECTION_REQUESTED"
            : "CORRECTION_ROUTED_TO_MANUAL_REVIEW",
          entityType: "correction_request",
          entityId: reqRow.id,
          previousState: { originalTransactionId: originalTxId.toString() } as Prisma.InputJsonValue,
          newState: {
            status: targetStatus,
            isSafe: safety.isSafe,
            blockingReasons: [...safety.blockingReasons],
          } as Prisma.InputJsonValue,
          reason: input.reason,
          correlationId,
        },
      });

      return reqRow;
    });

    return {
      request: this.toView(created),
      isSafe: safety.isSafe,
      blockingReasons: safety.blockingReasons,
      plannedMovementCount: safety.compensatingLines.length,
    };
  }

  /**
   * Approves and posts compensating reversal movements (FR-ADJ-005..009, T29, T36, T40):
   * - Requires `correction.approve` permission (T36)
   * - Freshly re-evaluates downstream safety: if unsafe (e.g. settled after request),
   *   routes to `MANUAL_REVIEW_REQUIRED`, makes ZERO mutation, and throws 422 ADJUSTMENT_REVIEW_REQUIRED (T29)!
   * - If safe, appends linked compensating movements (`reversal_of_id`) preserving original ledger rows (FR-ADJ-006/007).
   */
  async approveRequest(
    tenant: TenantContext,
    requestId: bigint,
    idempotencyKey: string,
    input: ApproveCorrectionRequest,
    correlationId: string = randomUUID(),
  ): Promise<ApproveCorrectionRequestResult> {
    if (!tenant.permissions.has(PERMISSIONS.CORRECTION_APPROVE)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin correction.approve diperlukan untuk menyetujui koreksi transaksi (T36).",
      );
    }
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    const existing = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.correctionRequest.findUnique({ where: { id: requestId } }),
    );
    if (!existing || existing.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Permintaan koreksi tidak ditemukan.");
    }
    if (existing.status === "POSTED") {
      throw new DomainException(
        ERROR_CODES.TRANSACTION_IMMUTABLE,
        "Permintaan koreksi sudah diposting sebelumnya.",
      );
    }

    const safety = await this.assessTransactionSafety(tenant, existing.originalTransactionId);
    if (!safety.isSafe) {
      await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
        await tx.correctionRequest.update({
          where: { id: requestId },
          data: { status: "MANUAL_REVIEW_REQUIRED" },
        });
        await tx.auditLog.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            actorId: tenant.userId,
            action: "CORRECTION_BLOCKED_UNSAFE_REVERSAL",
            entityType: "correction_request",
            entityId: requestId,
            previousState: { status: existing.status } as Prisma.InputJsonValue,
            newState: {
              status: "MANUAL_REVIEW_REQUIRED",
              blockingReasons: [...safety.blockingReasons],
            } as Prisma.InputJsonValue,
            reason: input.approvalNotes ?? existing.reason,
            correlationId,
          },
        });
      });

      throw new DomainException(
        ERROR_CODES.ADJUSTMENT_REVIEW_REQUIRED,
        "Reversal otomatis diblokir karena berdampak ke transaksi/settlement hilir; dialihkan ke manual review tanpa mutasi stok (T29).",
        {
          requestId: requestId.toString(),
          blockingReasons: [...safety.blockingReasons],
        },
      );
    }

    const snapshotHash = computeCorrectionSnapshotHash(
      existing.originalTransactionId,
      safety.compensatingLines,
    );

    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: "CORRECTION_REVERSAL",
      idempotencyKey: idempotencyKey.trim(),
      effectiveAt: new Date(input.effectiveAt),
      lines: safety.compensatingLines,
      beforeCommitHook: async (tx, inventoryTransactionId) => {
        const updated = await tx.correctionRequest.updateMany({
          where: { id: requestId, status: "PENDING" },
          data: {
            status: "POSTED",
            approvedBy: tenant.userId,
            approvedSnapshotHash: snapshotHash,
            correctionTransactionId: inventoryTransactionId,
          },
        });
        if (updated.count !== 1) {
          throw new DomainException(
            ERROR_CODES.TRANSACTION_IMMUTABLE,
            "Permintaan koreksi tidak lagi berstatus PENDING.",
          );
        }

        await tx.auditLog.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            actorId: tenant.userId,
            action: "CORRECTION_APPROVED",
            entityType: "correction_request",
            entityId: requestId,
            previousState: { status: "PENDING" } as Prisma.InputJsonValue,
            newState: {
              status: "POSTED",
              correctionTransactionId: inventoryTransactionId.toString(),
              snapshotHash,
            } as Prisma.InputJsonValue,
            reason: input.approvalNotes ?? existing.reason,
            correlationId,
          },
        });
      },
    });

    const refreshed = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.correctionRequest.findUniqueOrThrow({ where: { id: requestId } }),
    );

    return {
      request: this.toView(refreshed),
      posting,
    };
  }

  async listRequests(tenant: TenantContext): Promise<readonly CorrectionRequestView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.correctionRequest.findMany({
        where: { outletId: tenant.outletId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      }),
    );
    return rows.map((r) => this.toView(r));
  }

  private async assessTransactionSafety(
    tenant: TenantContext,
    originalTransactionId: bigint,
  ): Promise<ReversalSafetyAssessment> {
    return withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const origTx = await tx.inventoryTransaction.findUnique({
        where: { id: originalTransactionId },
        include: { stockMovements: { orderBy: { id: "asc" } } },
      });
      if (!origTx || origTx.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Transaksi persediaan tidak ditemukan.");
      }

      const movementIds = origTx.stockMovements.map((m) => m.id);

      const [existingReversalCount, postedCorrectionCount, settlementAsReceiptCount, saleOrders] =
        await Promise.all([
          movementIds.length === 0
            ? Promise.resolve(0)
            : tx.stockMovement.count({
                where: { reversalOfId: { in: movementIds } },
              }),
          tx.correctionRequest.count({
            where: { originalTransactionId, status: "POSTED" },
          }),
          movementIds.length === 0
            ? Promise.resolve(0)
            : tx.negativeStockSettlement.count({
                where: { receiptMovementId: { in: movementIds } },
              }),
          tx.salesOrder.findMany({
            where: { inventoryTransactionId: originalTransactionId },
            select: {
              items: {
                select: {
                  consumptions: {
                    select: {
                      deficits: { select: { id: true } },
                    },
                  },
                },
              },
            },
          }),
        ]);

      const hasDeficitOrSettlementAsSale = saleOrders.some((o) =>
        o.items.some((i) => i.consumptions.some((c) => c.deficits.length > 0)),
      );

      const movementModels: OriginalMovementForReversal[] = [];
      for (const m of origTx.stockMovements) {
        const laterCount = await tx.stockMovement.count({
          where: {
            outletId: tenant.outletId,
            itemId: m.itemId,
            sequence: { gt: m.sequence },
          },
        });
        movementModels.push({
          id: m.id,
          itemId: m.itemId,
          movementType: m.movementType,
          qtyDelta: m.qtyDelta.toFixed(6),
          valueDelta: m.valueDelta.toFixed(6),
          sequence: m.sequence,
          hasSubsequentMovementsOnItem: laterCount > 0,
        });
      }

      return evaluateReversalSafety({
        originalTransactionId,
        movements: movementModels,
        alreadyReversed: existingReversalCount > 0 || postedCorrectionCount > 0,
        hasSettlementAsReceipt: settlementAsReceiptCount > 0,
        hasDeficitOrSettlementAsSale,
      });
    });
  }

  private toView(row: {
    id: bigint;
    originalTransactionId: bigint;
    status: string;
    reason: string;
    requestedBy: bigint;
    approvedBy: bigint | null;
    approvedSnapshotHash: string | null;
    correctionTransactionId: bigint | null;
    createdAt: Date;
  }): CorrectionRequestView {
    return {
      id: row.id.toString(),
      originalTransactionId: row.originalTransactionId.toString(),
      status: row.status,
      reason: row.reason,
      requestedBy: row.requestedBy.toString(),
      approvedBy: row.approvedBy ? row.approvedBy.toString() : null,
      approvedSnapshotHash: row.approvedSnapshotHash,
      correctionTransactionId: row.correctionTransactionId
        ? row.correctionTransactionId.toString()
        : null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
