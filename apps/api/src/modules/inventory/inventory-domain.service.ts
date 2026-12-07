import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ERROR_CODES } from "@kalastock/contracts";
import {
  applyNormalReceipt,
  applyPositiveOutflow,
  applySaleConsumption,
  DomainCalculationError,
  KalaDecimal,
  parseStrictDecimal,
  quantizeDecimal,
  settleReceiptAgainstDeficits,
  UNIT_COST_SCALE,
  VALUE_SCALE,
  type CostStatus,
  type CreatedDeficitPlan,
  type OpenDeficitState,
  type ReceiptSettlementResult,
  type StockBalanceState,
} from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  assertIdempotencyPayloadMatch,
  computePayloadHash,
  sortUniqueItemIdsForLock,
} from "./inventory-posting.helpers";
import { planSettlementLedgerEntries } from "./inventory-settlement.helpers";

export type InventoryPostingLine =
  | {
      readonly itemId: bigint;
      readonly direction: "IN";
      readonly movementType: string;
      readonly qty: string;
      readonly totalCost: string;
      readonly reversalOfId?: bigint;
    }
  | {
      readonly itemId: bigint;
      readonly direction: "OUT";
      readonly movementType: string;
      readonly qty: string;
      readonly reversalOfId?: bigint;
    }
  | {
      readonly itemId: bigint;
      readonly direction: "IN_FROM_OUTFLOW_TOTAL";
      readonly movementType: string;
      readonly qty: string;
    }
  | {
      readonly itemId: bigint;
      readonly direction: "SALE_OUT";
      readonly movementType: "SALE_OUT";
      readonly qty: string;
    };

export interface PostInventoryCommand {
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly effectiveAt: Date;
  readonly lines: readonly InventoryPostingLine[];
  /**
   * Optional optimistic-lock version expectations checked AFTER acquiring FOR UPDATE locks
   * (FR-COUNT-009 / T27: rejects stale opname baseline with 409 STOCK_COUNT_CONFLICT).
   */
  readonly expectedVersions?: ReadonlyMap<bigint, bigint>;
  readonly beforeCommitHook?: (
    tx: Prisma.TransactionClient,
    inventoryTransactionId: bigint,
    postedMovements: readonly PostedMovementSummary[],
  ) => Promise<void>;
}

export interface SaleAllocationSummary {
  readonly coveredQty: string;
  readonly deficitQty: string;
  readonly knownCogs: string;
  readonly originalCogs: string | null;
  readonly costStatus: CostStatus;
  readonly deficitRecord: CreatedDeficitPlan | null;
}

export interface PostedMovementSummary {
  readonly id: string;
  readonly itemId: string;
  readonly movementType: string;
  readonly qtyDelta: string;
  readonly valueDelta: string;
  readonly balanceAfter: string;
  readonly valueAfter: string;
  readonly unitCostSnapshot: string | null;
  readonly costStatus: CostStatus;
  readonly sequence: string;
  readonly saleAllocation?: SaleAllocationSummary;
}

export interface PostInventoryResult {
  readonly inventoryTransactionId: string;
  readonly idempotentReplay: boolean;
  readonly postedAt: string;
  readonly movements: readonly PostedMovementSummary[];
}

interface LockedBalanceRow {
  readonly id: bigint;
  readonly item_id: bigint;
  readonly current_qty: Prisma.Decimal;
  readonly signed_book_value: Prisma.Decimal;
  readonly avg_unit_cost: Prisma.Decimal | null;
  readonly last_known_cost: Prisma.Decimal | null;
  readonly version: bigint;
}

interface SequenceRow {
  readonly item_id: bigint;
  readonly max_seq: bigint;
}

interface LockedDeficitRow {
  readonly id: bigint;
  readonly sales_item_consumption_id: bigint;
  readonly sequence: bigint;
  readonly remaining_qty: Prisma.Decimal;
  readonly provisional_unit_cost: Prisma.Decimal | null;
  readonly remaining_provisional_value: Prisma.Decimal;
}

const MAX_TX_RETRIES = 3;

function isRetryablePgError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const record = err as { code?: string; meta?: { code?: string } };
  const pgCode = record.meta?.code ?? record.code;
  return pgCode === "40P01" || pgCode === "40001" || pgCode === "P2034";
}

function mapDomainCalcError(err: DomainCalculationError): DomainException {
  if (err.code === "INSUFFICIENT_STOCK") {
    return new DomainException(ERROR_CODES.INSUFFICIENT_STOCK, err.message);
  }
  return new DomainException(ERROR_CODES.VALIDATION_ERROR, err.message, {
    domainCode: err.code,
  });
}

/**
 * Authoritative Inventory Domain Service (AGENTS.md & SDD §6).
 * Sole authorized writer for `inventory_transactions`, `stock_movements`, and `outlet_item_stocks`.
 */
@Injectable()
export class InventoryDomainService {
  constructor(private readonly prisma: PrismaService) {}

  async postMovements(
    tenant: TenantContext,
    command: PostInventoryCommand,
  ): Promise<PostInventoryResult> {
    if (!command.idempotencyKey || command.idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Idempotency-Key wajib diisi.");
    }
    if (command.lines.length === 0) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Minimal satu baris mutasi stok diperlukan.",
      );
    }

    const payloadHash = computePayloadHash({
      outletId: tenant.outletId,
      operation: command.operation,
      effectiveAt: command.effectiveAt,
      lines: command.lines,
    });

    for (let attempt = 1; attempt <= MAX_TX_RETRIES; attempt += 1) {
      try {
        return await this.executePostingTransaction(tenant, command, payloadHash);
      } catch (err) {
        if (isRetryablePgError(err) && attempt < MAX_TX_RETRIES) {
          const jitterMs = 15 * attempt + Math.floor(Math.random() * 20);
          await new Promise((resolve) => setTimeout(resolve, jitterMs));
          continue;
        }
        throw err;
      }
    }

    throw new DomainException(
      ERROR_CODES.SERVICE_UNAVAILABLE,
      "Transaksi persediaan gagal setelah batas retry.",
    );
  }

  private async executePostingTransaction(
    tenant: TenantContext,
    command: PostInventoryCommand,
    payloadHash: string,
  ): Promise<PostInventoryResult> {
    return withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const postedAt = new Date();

      // 1. Atomic idempotency claim: concurrent identical requests block on unique index until winner commits/rolls back.
      const inserted = await tx.$queryRaw<Array<{ id: bigint; posted_at: Date }>>`
        INSERT INTO inventory_transactions (
          organization_id, outlet_id, operation, idempotency_key, payload_hash, actor_id, effective_at, posted_at
        )
        VALUES (
          ${tenant.organizationId}, ${tenant.outletId}, ${command.operation},
          ${command.idempotencyKey}, ${payloadHash}, ${tenant.userId}, ${command.effectiveAt}, ${postedAt}
        )
        ON CONFLICT (organization_id, operation, idempotency_key) DO NOTHING
        RETURNING id, posted_at
      `;

      if (inserted.length === 0) {
        const existingRows = await tx.$queryRaw<
          Array<{ id: bigint; payload_hash: string; posted_at: Date }>
        >`
          SELECT id, payload_hash, posted_at
          FROM inventory_transactions
          WHERE organization_id = ${tenant.organizationId}
            AND operation = ${command.operation}
            AND idempotency_key = ${command.idempotencyKey}
          FOR SHARE
        `;

        const existing = existingRows[0];
        if (!existing) {
          throw new DomainException(
            ERROR_CODES.SERVICE_UNAVAILABLE,
            "Gagal membaca status idempotency transaksi.",
          );
        }

        assertIdempotencyPayloadMatch(existing.payload_hash, payloadHash);

        const existingMovements = await tx.stockMovement.findMany({
          where: { inventoryTransactionId: existing.id },
          orderBy: { id: "asc" },
        });

        return {
          inventoryTransactionId: existing.id.toString(),
          idempotentReplay: true,
          postedAt: existing.posted_at.toISOString(),
          movements: existingMovements.map((m) => ({
            id: m.id.toString(),
            itemId: m.itemId.toString(),
            movementType: m.movementType,
            qtyDelta: m.qtyDelta.toFixed(6),
            valueDelta: m.valueDelta.toFixed(6),
            balanceAfter: m.balanceAfter.toFixed(6),
            valueAfter: m.valueAfter.toFixed(6),
            unitCostSnapshot: m.unitCostSnapshot ? m.unitCostSnapshot.toFixed(10) : null,
            costStatus: m.costStatus as CostStatus,
            sequence: m.sequence.toString(),
          })),
        };
      }

      const txHeader = inserted[0]!;
      const lockedItemIds = sortUniqueItemIdsForLock([
        ...command.lines.map((line) => line.itemId),
        ...(command.expectedVersions ? Array.from(command.expectedVersions.keys()) : []),
      ]);
      if (lockedItemIds.length === 0) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Daftar item untuk penguncian saldo tidak boleh kosong.",
        );
      }

      // 2. Ensure balance rows exist in deterministic ascending item order (conflict-safe).
      for (const itemId of lockedItemIds) {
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

      // 3. Acquire row-level FOR UPDATE locks in deterministic (outlet_id, item_id) order to prevent deadlocks.
      const lockedRows = await tx.$queryRaw<LockedBalanceRow[]>`
        SELECT id, item_id, current_qty, signed_book_value, avg_unit_cost, last_known_cost, version
        FROM outlet_item_stocks
        WHERE organization_id = ${tenant.organizationId}
          AND outlet_id = ${tenant.outletId}
          AND item_id IN (${Prisma.join(lockedItemIds)})
        ORDER BY outlet_id ASC, item_id ASC
        FOR UPDATE
      `;

      const balanceByItem = new Map<bigint, StockBalanceState>();
      const versionByItem = new Map<bigint, bigint>();
      for (const row of lockedRows) {
        balanceByItem.set(row.item_id, {
          currentQty: row.current_qty.toFixed(6),
          signedBookValue: row.signed_book_value.toFixed(6),
          avgUnitCost: row.avg_unit_cost ? row.avg_unit_cost.toFixed(10) : null,
          lastKnownCost: row.last_known_cost ? row.last_known_cost.toFixed(10) : null,
        });
        versionByItem.set(row.item_id, BigInt(row.version));
      }

      // 3b. Enforce optimistic baseline version checks under lock (T27 stale stock opname protection).
      if (command.expectedVersions && command.expectedVersions.size > 0) {
        for (const [itemId, expectedVersion] of command.expectedVersions.entries()) {
          const actualVersion = versionByItem.get(itemId);
          if (actualVersion === undefined || actualVersion !== expectedVersion) {
            throw new DomainException(
              ERROR_CODES.STOCK_COUNT_CONFLICT,
              `Saldo item ${itemId.toString()} berubah sejak baseline opname dibuat; harap lakukan recount (T27).`,
              {
                itemId: itemId.toString(),
                expectedVersion: expectedVersion.toString(),
                actualVersion: actualVersion?.toString() ?? null,
              },
            );
          }
        }
      }

      // 4. Read current max movement sequence per locked item.
      const seqRows = await tx.$queryRaw<SequenceRow[]>`
        SELECT item_id, COALESCE(MAX(sequence), 0) AS max_seq
        FROM stock_movements
        WHERE organization_id = ${tenant.organizationId}
          AND outlet_id = ${tenant.outletId}
          AND item_id IN (${Prisma.join(lockedItemIds)})
        GROUP BY item_id
      `;
      const seqByItem = new Map<bigint, bigint>();
      for (const row of seqRows) {
        seqByItem.set(row.item_id, BigInt(row.max_seq));
      }

      // 5. Evaluate each line via pure @kalastock/domain calculators and append immutable ledger rows.
      const postedMovements: PostedMovementSummary[] = [];
      const lastMovementIdByItem = new Map<bigint, bigint>();
      let accumulatedOutflowCost = new KalaDecimal(0);
      let sawOutflow = false;

      for (const line of command.lines) {
        const currentBalance = balanceByItem.get(line.itemId);
        if (!currentBalance) {
          throw new DomainException(
            ERROR_CODES.NOT_FOUND,
            `Saldo item ${line.itemId.toString()} tidak ditemukan.`,
          );
        }

        const currentQtyDec = parseStrictDecimal(currentBalance.currentQty, "currentQty");

        // Receipt against negative stock triggers atomic oldest-first deficit settlement (KS-013, T12-T16, T43-T44).
        if (
          (line.direction === "IN" || line.direction === "IN_FROM_OUTFLOW_TOTAL") &&
          currentQtyDec.lt(0)
        ) {
          let receiptTotalCost: string;
          if (line.direction === "IN") {
            receiptTotalCost = line.totalCost;
          } else {
            if (!sawOutflow) {
              throw new DomainException(
                ERROR_CODES.VALIDATION_ERROR,
                "Baris IN_FROM_OUTFLOW_TOTAL memerlukan minimal satu baris OUT sebelumnya.",
              );
            }
            receiptTotalCost = accumulatedOutflowCost.isZero()
              ? "0.000000"
              : quantizeDecimal(accumulatedOutflowCost, VALUE_SCALE);
          }

          const lockedDeficits = await tx.$queryRaw<LockedDeficitRow[]>`
            SELECT
              id,
              sales_item_consumption_id,
              sequence,
              remaining_qty,
              provisional_unit_cost,
              remaining_provisional_value
            FROM negative_stock_deficits
            WHERE organization_id = ${tenant.organizationId}
              AND outlet_id = ${tenant.outletId}
              AND item_id = ${line.itemId}
              AND remaining_qty > 0
            ORDER BY sequence ASC, id ASC
            FOR UPDATE
          `;

          const deficitConsumptionById = new Map<string, bigint>();
          const openDeficits: OpenDeficitState[] = lockedDeficits.map((d) => {
            const idStr = d.id.toString();
            deficitConsumptionById.set(idStr, d.sales_item_consumption_id);
            return {
              id: idStr,
              sequence: BigInt(d.sequence),
              remainingQty: d.remaining_qty.toFixed(6),
              provisionalUnitCost: d.provisional_unit_cost
                ? d.provisional_unit_cost.toFixed(10)
                : null,
              remainingProvisionalValue: d.remaining_provisional_value.toFixed(6),
            };
          });

          let settlement: ReceiptSettlementResult;
          try {
            settlement = settleReceiptAgainstDeficits({
              balance: currentBalance,
              receiptQty: line.qty,
              receiptTotalCost,
              openDeficits,
            });
          } catch (err) {
            if (err instanceof DomainCalculationError) {
              throw mapDomainCalcError(err);
            }
            throw err;
          }

          const ledgerEntries = planSettlementLedgerEntries(
            currentBalance,
            line.movementType,
            settlement,
          );
          if (ledgerEntries.length === 0) {
            throw new DomainException(
              ERROR_CODES.INTERNAL_ERROR,
              "Rencana ledger settlement tidak boleh kosong.",
            );
          }

          let receiptMovementId: bigint | null = null;
          let lastCreatedId: bigint | null = null;

          for (const entry of ledgerEntries) {
            const nextSeq = (seqByItem.get(line.itemId) ?? 0n) + 1n;
            seqByItem.set(line.itemId, nextSeq);

            const createdMovement = await tx.stockMovement.create({
              data: {
                organizationId: tenant.organizationId,
                outletId: tenant.outletId,
                itemId: line.itemId,
                inventoryTransactionId: txHeader.id,
                movementType: entry.movementType,
                qtyDelta: entry.qtyDelta,
                valueDelta: entry.valueDelta,
                balanceAfter: entry.balanceAfter,
                valueAfter: entry.valueAfter,
                unitCostSnapshot: entry.unitCostSnapshot,
                costStatus: "FINAL",
                sequence: nextSeq,
                effectiveAt: command.effectiveAt,
                postedAt: txHeader.posted_at,
              },
            });

            if (entry.isReceiptMovement) {
              receiptMovementId = createdMovement.id;
            }
            lastCreatedId = createdMovement.id;

            postedMovements.push({
              id: createdMovement.id.toString(),
              itemId: line.itemId.toString(),
              movementType: entry.movementType,
              qtyDelta: entry.qtyDelta,
              valueDelta: entry.valueDelta,
              balanceAfter: entry.balanceAfter,
              valueAfter: entry.valueAfter,
              unitCostSnapshot: entry.unitCostSnapshot,
              costStatus: "FINAL",
              sequence: nextSeq.toString(),
            });
          }

          if (receiptMovementId === null || lastCreatedId === null) {
            throw new DomainException(
              ERROR_CODES.INTERNAL_ERROR,
              "Receipt movement untuk settlement gagal dibuat.",
            );
          }

          for (const alloc of settlement.allocations) {
            const deficitBigId = BigInt(alloc.deficitId);
            await tx.negativeStockDeficit.update({
              where: { id: deficitBigId },
              data: {
                remainingQty: alloc.nextRemainingQty,
                remainingProvisionalValue: alloc.nextRemainingProvisionalValue,
                status: alloc.nextStatus,
              },
            });

            const createdSettlement = await tx.negativeStockSettlement.create({
              data: {
                organizationId: tenant.organizationId,
                deficitId: deficitBigId,
                receiptMovementId,
                qty: alloc.settledQty,
                receiptValue: alloc.receiptValueAllocated,
                provisionalValue: alloc.provisionalValueAllocated,
                postedAt: txHeader.posted_at,
              },
            });

            const cogsAdjDec = parseStrictDecimal(alloc.cogsAdjustment, "cogsAdjustment");
            if (!cogsAdjDec.isZero()) {
              await tx.costAdjustment.create({
                data: {
                  organizationId: tenant.organizationId,
                  outletId: tenant.outletId,
                  inventoryTransactionId: txHeader.id,
                  settlementId: createdSettlement.id,
                  salesItemConsumptionId: deficitConsumptionById.get(alloc.deficitId) ?? null,
                  itemId: line.itemId,
                  amount: alloc.cogsAdjustment,
                  kind: "NEGATIVE_STOCK_SETTLEMENT",
                  reason: "Settlement defisit stok negatif dari penerimaan persediaan",
                  actorId: tenant.userId,
                  postedAt: txHeader.posted_at,
                },
              });
            }
          }

          balanceByItem.set(line.itemId, settlement.nextBalance);
          lastMovementIdByItem.set(line.itemId, lastCreatedId);
          continue;
        }

        let valuation: {
          readonly qtyDelta: string;
          readonly valueDelta: string;
          readonly unitCostSnapshot: string | null;
          readonly nextBalance: StockBalanceState;
        };
        let movementCostStatus: CostStatus = "FINAL";
        let saleAllocation: SaleAllocationSummary | undefined;
        try {
          if (line.direction === "IN") {
            valuation = applyNormalReceipt({
              balance: currentBalance,
              receiptQty: line.qty,
              receiptTotalCost: line.totalCost,
            });
          } else if (line.direction === "OUT") {
            valuation = applyPositiveOutflow({
              balance: currentBalance,
              outflowQty: line.qty,
            });
            accumulatedOutflowCost = accumulatedOutflowCost.plus(
              new KalaDecimal(valuation.valueDelta).abs(),
            );
            sawOutflow = true;
          } else if (line.direction === "SALE_OUT") {
            const saleRes = applySaleConsumption({
              balance: currentBalance,
              requiredQty: line.qty,
            });
            const effectiveUnitCost =
              saleRes.originalCogs !== null
                ? quantizeDecimal(
                    new KalaDecimal(saleRes.originalCogs).div(new KalaDecimal(line.qty)),
                    UNIT_COST_SCALE,
                  )
                : null;
            valuation = {
              qtyDelta: saleRes.qtyDelta,
              valueDelta: saleRes.valueDelta,
              unitCostSnapshot: effectiveUnitCost,
              nextBalance: saleRes.nextBalance,
            };
            movementCostStatus = saleRes.costStatus;
            saleAllocation = {
              coveredQty: saleRes.coveredQty,
              deficitQty: saleRes.deficitQty,
              knownCogs: saleRes.knownCogs,
              originalCogs: saleRes.originalCogs,
              costStatus: saleRes.costStatus,
              deficitRecord: saleRes.deficitRecord,
            };
          } else {
            if (!sawOutflow) {
              throw new DomainException(
                ERROR_CODES.VALIDATION_ERROR,
                "Baris IN_FROM_OUTFLOW_TOTAL memerlukan minimal satu baris OUT sebelumnya.",
              );
            }
            const derivedTotalCost = accumulatedOutflowCost.isZero()
              ? "0.000000"
              : quantizeDecimal(accumulatedOutflowCost, VALUE_SCALE);
            valuation = applyNormalReceipt({
              balance: currentBalance,
              receiptQty: line.qty,
              receiptTotalCost: derivedTotalCost,
            });
          }
        } catch (err) {
          if (err instanceof DomainCalculationError) {
            throw mapDomainCalcError(err);
          }
          throw err;
        }

        const nextSeq = (seqByItem.get(line.itemId) ?? 0n) + 1n;
        seqByItem.set(line.itemId, nextSeq);

        const reversalOfId =
          line.direction === "IN" || line.direction === "OUT" ? (line.reversalOfId ?? null) : null;

        const createdMovement = await tx.stockMovement.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            itemId: line.itemId,
            inventoryTransactionId: txHeader.id,
            movementType: line.movementType,
            qtyDelta: valuation.qtyDelta,
            valueDelta: valuation.valueDelta,
            balanceAfter: valuation.nextBalance.currentQty,
            valueAfter: valuation.nextBalance.signedBookValue,
            unitCostSnapshot: valuation.unitCostSnapshot,
            costStatus: movementCostStatus,
            sequence: nextSeq,
            reversalOfId,
            effectiveAt: command.effectiveAt,
            postedAt: txHeader.posted_at,
          },
        });

        balanceByItem.set(line.itemId, valuation.nextBalance);
        lastMovementIdByItem.set(line.itemId, createdMovement.id);

        postedMovements.push({
          id: createdMovement.id.toString(),
          itemId: line.itemId.toString(),
          movementType: line.movementType,
          qtyDelta: valuation.qtyDelta,
          valueDelta: valuation.valueDelta,
          balanceAfter: valuation.nextBalance.currentQty,
          valueAfter: valuation.nextBalance.signedBookValue,
          unitCostSnapshot: valuation.unitCostSnapshot,
          costStatus: movementCostStatus,
          sequence: nextSeq.toString(),
          ...(saleAllocation ? { saleAllocation } : {}),
        });
      }

      // 6. Persist updated balance projections atomically.
      for (const itemId of lockedItemIds) {
        const finalBalance = balanceByItem.get(itemId);
        const lastMovementId = lastMovementIdByItem.get(itemId);
        if (!finalBalance || !lastMovementId) continue;

        await tx.outletItemStock.update({
          where: { outletId_itemId: { outletId: tenant.outletId, itemId } },
          data: {
            currentQty: finalBalance.currentQty,
            signedBookValue: finalBalance.signedBookValue,
            avgUnitCost: finalBalance.avgUnitCost,
            lastKnownCost: finalBalance.lastKnownCost,
            version: { increment: 1n },
            lastMovementId,
          },
        });
      }

      // 7. Optional hook for caller business document update or T19 rollback injection.
      if (command.beforeCommitHook) {
        await command.beforeCommitHook(tx, txHeader.id, postedMovements);
      }

      return {
        inventoryTransactionId: txHeader.id.toString(),
        idempotentReplay: false,
        postedAt: txHeader.posted_at.toISOString(),
        movements: postedMovements,
      };
    });
  }
}
