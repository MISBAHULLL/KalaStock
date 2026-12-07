import { createHash } from "node:crypto";
import { ERROR_CODES } from "@kalastock/contracts";
import {
  DISPLAY_AMOUNT_SCALE,
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantizeDecimal,
  VALUE_SCALE,
} from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine } from "../inventory/inventory-domain.service";

export interface OriginalMovementForReversal {
  readonly id: bigint;
  readonly itemId: bigint;
  readonly movementType: string;
  readonly qtyDelta: string;
  readonly valueDelta: string;
  readonly sequence: bigint;
  readonly hasSubsequentMovementsOnItem: boolean;
}

export interface ReversalSafetyContext {
  readonly originalTransactionId: bigint;
  readonly movements: readonly OriginalMovementForReversal[];
  readonly alreadyReversed: boolean;
  readonly hasSettlementAsReceipt: boolean;
  readonly hasDeficitOrSettlementAsSale: boolean;
}

export interface ReversalSafetyAssessment {
  readonly isSafe: boolean;
  readonly blockingReasons: readonly string[];
  readonly compensatingLines: readonly InventoryPostingLine[];
}

export function computeCorrectionSnapshotHash(
  originalTransactionId: bigint,
  compensatingLines: readonly InventoryPostingLine[],
): string {
  const canonical = {
    originalTransactionId: originalTransactionId.toString(),
    lines: compensatingLines.map((line) => ({
      itemId: line.itemId.toString(),
      direction: line.direction,
      movementType: line.movementType,
      qty: line.qty,
      ...(line.direction === "IN" ? { totalCost: line.totalCost } : {}),
      ...(line.direction === "IN" || line.direction === "OUT"
        ? { reversalOfId: line.reversalOfId?.toString() ?? null }
        : {}),
    })),
  };
  return createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}

export function evaluateReversalSafety(
  context: ReversalSafetyContext,
): ReversalSafetyAssessment {
  const reasons = new Set<string>();

  if (context.movements.length === 0) {
    reasons.add("NO_MOVEMENTS_TO_REVERSE");
  }
  if (context.alreadyReversed) {
    reasons.add("ALREADY_REVERSED");
  }
  if (context.hasSettlementAsReceipt) {
    reasons.add("DOWNSTREAM_SETTLEMENT_EXISTS");
  }
  if (context.hasDeficitOrSettlementAsSale) {
    reasons.add("DEFICIT_OR_SETTLEMENT_LINKED");
  }

  for (const m of context.movements) {
    if (m.movementType === "VALUE_ADJUSTMENT") {
      reasons.add("CONTAINS_VALUE_ADJUSTMENT");
    }
    const qtyDec = parseStrictDecimal(m.qtyDelta, "qtyDelta");
    if (qtyDec.gt(0) && m.hasSubsequentMovementsOnItem) {
      reasons.add("DOWNSTREAM_MOVEMENTS_AFTER_RECEIPT");
    }
  }

  if (reasons.size > 0) {
    return {
      isSafe: false,
      blockingReasons: Array.from(reasons),
      compensatingLines: [],
    };
  }

  const compensatingLines: InventoryPostingLine[] = [];
  for (const m of context.movements) {
    const qtyDec = parseStrictDecimal(m.qtyDelta, "qtyDelta");
    if (qtyDec.lt(0)) {
      const valueAbs = parseStrictDecimal(m.valueDelta, "valueDelta").abs();
      compensatingLines.push({
        itemId: m.itemId,
        direction: "IN",
        movementType: "REVERSAL_IN",
        qty: quantizeDecimal(qtyDec.abs(), QUANTITY_SCALE),
        totalCost: valueAbs.isZero() ? "0.000000" : quantizeDecimal(valueAbs, VALUE_SCALE),
        reversalOfId: m.id,
      });
    } else if (qtyDec.gt(0)) {
      compensatingLines.push({
        itemId: m.itemId,
        direction: "OUT",
        movementType: "REVERSAL_OUT",
        qty: quantizeDecimal(qtyDec, QUANTITY_SCALE),
        reversalOfId: m.id,
      });
    }
  }

  return {
    isSafe: true,
    blockingReasons: [],
    compensatingLines,
  };
}

export interface ValidatedRefundTotals {
  readonly refundAmount: string;
  readonly totalRefundedAfter: string;
  readonly effectiveNetRevenueAfterRefunds: string;
}

export function validateSalesRefundAmount(
  netRevenue: string,
  alreadyRefundedTotal: string,
  requestedAmount: string,
): ValidatedRefundTotals {
  const netDec = parseStrictDecimal(netRevenue, "netRevenue");
  const prevRefundedDec = parseStrictDecimal(alreadyRefundedTotal, "alreadyRefundedTotal");
  const reqDec = parseStrictDecimal(requestedAmount, "requestedAmount");

  if (reqDec.lte(0)) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Nominal refund harus lebih besar dari 0.",
    );
  }

  const nextTotalDec = prevRefundedDec.plus(reqDec);
  if (nextTotalDec.gt(netDec)) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Total refund tidak boleh melebihi netRevenue transaksi penjualan.",
    );
  }

  const effectiveNetDec = netDec.minus(nextTotalDec);

  return {
    refundAmount: quantizeDecimal(reqDec, DISPLAY_AMOUNT_SCALE),
    totalRefundedAfter: quantizeDecimal(nextTotalDec, DISPLAY_AMOUNT_SCALE),
    effectiveNetRevenueAfterRefunds: effectiveNetDec.isZero()
      ? "0.00"
      : quantizeDecimal(effectiveNetDec, DISPLAY_AMOUNT_SCALE),
  };
}

export {
  DISPLAY_AMOUNT_SCALE,
  DomainException,
  ERROR_CODES,
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantizeDecimal,
  VALUE_SCALE,
};
