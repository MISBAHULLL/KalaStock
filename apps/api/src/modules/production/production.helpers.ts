import { ERROR_CODES } from "@kalastock/contracts";
import {
  computeProductionBatchValuation,
  KalaDecimal,
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantizeDecimal,
  VALUE_SCALE,
  type ProductionBatchValuationResult,
} from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type {
  InventoryPostingLine,
  PostedMovementSummary,
} from "../inventory/inventory-domain.service";

export interface ProductionInputToPost {
  readonly itemId: bigint;
  readonly consumedQty: string;
}

export interface PostedProductionSummary {
  readonly valuation: ProductionBatchValuationResult;
  readonly inputCostByItemId: ReadonlyMap<
    string,
    { readonly unitCostSnapshot: string | null; readonly totalCost: string }
  >;
}

export function buildProductionPostingLines(
  inputs: readonly ProductionInputToPost[],
  outputItemId: bigint,
  actualYieldQty: string,
): InventoryPostingLine[] {
  if (inputs.length === 0) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Minimal satu bahan input produksi diperlukan.",
    );
  }

  let actualYieldDec: ReturnType<typeof parseStrictDecimal>;
  try {
    actualYieldDec = parseStrictDecimal(actualYieldQty, "actualYieldQty");
  } catch {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "actualYieldQty tidak valid.");
  }
  if (actualYieldDec.lt(0)) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "actualYieldQty tidak boleh negatif.",
    );
  }

  const seen = new Set<bigint>();
  const normalizedInputs: Array<{ itemId: bigint; qty: string }> = [];

  for (const line of inputs) {
    if (seen.has(line.itemId)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Duplikasi bahan input dalam satu batch produksi tidak diizinkan.",
      );
    }
    if (line.itemId === outputItemId) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Output item tidak boleh menjadi input dalam batch produksinya sendiri.",
      );
    }

    let consumedDec: ReturnType<typeof parseStrictDecimal>;
    try {
      consumedDec = parseStrictDecimal(line.consumedQty, "consumedQty");
    } catch {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "consumedQty tidak valid.");
    }
    if (consumedDec.lte(0)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "consumedQty harus lebih besar dari 0.",
      );
    }

    seen.add(line.itemId);
    normalizedInputs.push({
      itemId: line.itemId,
      qty: quantizeDecimal(consumedDec, QUANTITY_SCALE),
    });
  }

  normalizedInputs.sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0));

  const lines: InventoryPostingLine[] = normalizedInputs.map((item) => ({
    itemId: item.itemId,
    direction: "OUT",
    movementType: "PRODUCTION_OUT",
    qty: item.qty,
  }));

  if (actualYieldDec.gt(0)) {
    lines.push({
      itemId: outputItemId,
      direction: "IN_FROM_OUTFLOW_TOTAL",
      movementType: "PRODUCTION_IN",
      qty: quantizeDecimal(actualYieldDec, QUANTITY_SCALE),
    });
  }

  return lines;
}

/**
 * Summarizes posted `PRODUCTION_OUT` movements into exact input cost snapshots and
 * authoritative T09/T10 valuation metrics.
 */
export function summarizePostedProductionMovements(
  postedMovements: readonly PostedMovementSummary[],
  expectedYieldQty: string,
  actualYieldQty: string,
): PostedProductionSummary {
  let totalInputCostAcc = new KalaDecimal(0);
  const inputCostByItemId = new Map<
    string,
    { readonly unitCostSnapshot: string | null; readonly totalCost: string }
  >();

  for (const mv of postedMovements) {
    if (mv.movementType !== "PRODUCTION_OUT") continue;
    const costAbs = new KalaDecimal(mv.valueDelta).abs();
    totalInputCostAcc = totalInputCostAcc.plus(costAbs);
    inputCostByItemId.set(mv.itemId, {
      unitCostSnapshot: mv.unitCostSnapshot,
      totalCost: costAbs.isZero() ? "0.000000" : quantizeDecimal(costAbs, VALUE_SCALE),
    });
  }

  const totalInputCost = totalInputCostAcc.isZero()
    ? "0.000000"
    : quantizeDecimal(totalInputCostAcc, VALUE_SCALE);

  const valuation = computeProductionBatchValuation({
    totalInputCost,
    expectedYieldQty,
    actualYieldQty,
  });

  return { valuation, inputCostByItemId };
}

export { DomainException, ERROR_CODES, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal };
