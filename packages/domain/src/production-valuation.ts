import {
  applyNormalReceipt,
  parseStrictDecimal,
  VALUE_SCALE,
  type MovementValuationResult,
  type StockBalanceState,
} from "./inventory-valuation";
import {
  DomainCalculationError,
  QUANTITY_SCALE,
  quantizeDecimal,
  UNIT_COST_SCALE,
} from "./unit-conversion";

export type ProductionOutcome = "PRODUCED" | "FAILED_LOSS";

export interface ProductionBatchValuationInput {
  readonly totalInputCost: string;
  readonly expectedYieldQty: string;
  readonly actualYieldQty: string;
}

export interface ProductionBatchValuationResult {
  readonly outcome: ProductionOutcome;
  readonly totalInputCost: string;
  readonly expectedYieldQty: string;
  readonly actualYieldQty: string;
  readonly yieldVarianceQty: string;
  readonly outputUnitCost: string | null;
  readonly productionLoss: string;
}

export interface ProductionOutputReceiptInput extends ProductionBatchValuationInput {
  readonly outputBalance: StockBalanceState;
}

export interface ProductionOutputReceiptResult {
  readonly valuation: ProductionBatchValuationResult;
  readonly outputMovement: MovementValuationResult | null;
  readonly nextOutputBalance: StockBalanceState;
}

export function computeProductionBatchValuation(
  input: ProductionBatchValuationInput,
): ProductionBatchValuationResult {
  const totalInputCostDec = parseStrictDecimal(input.totalInputCost, "totalInputCost");
  const expectedYieldDec = parseStrictDecimal(input.expectedYieldQty, "expectedYieldQty");
  const actualYieldDec = parseStrictDecimal(input.actualYieldQty, "actualYieldQty");

  if (totalInputCostDec.lt(0)) {
    throw new DomainCalculationError("INVALID_COST", "totalInputCost tidak boleh negatif.");
  }
  if (expectedYieldDec.lte(0)) {
    throw new DomainCalculationError(
      "INVALID_YIELD",
      "expectedYieldQty harus lebih besar dari 0.",
    );
  }
  if (actualYieldDec.lt(0)) {
    throw new DomainCalculationError("INVALID_YIELD", "actualYieldQty tidak boleh negatif.");
  }

  const varianceDec = actualYieldDec.minus(expectedYieldDec);
  const totalInputCost = totalInputCostDec.isZero()
    ? "0.000000"
    : quantizeDecimal(totalInputCostDec, VALUE_SCALE);
  const expectedYieldQty = quantizeDecimal(expectedYieldDec, QUANTITY_SCALE);
  const actualYieldQty = actualYieldDec.isZero()
    ? "0.000000"
    : quantizeDecimal(actualYieldDec, QUANTITY_SCALE);
  const yieldVarianceQty = varianceDec.isZero()
    ? "0.000000"
    : quantizeDecimal(varianceDec, QUANTITY_SCALE);

  if (actualYieldDec.isZero()) {
    return {
      outcome: "FAILED_LOSS",
      totalInputCost,
      expectedYieldQty,
      actualYieldQty,
      yieldVarianceQty,
      outputUnitCost: null,
      productionLoss: totalInputCost,
    };
  }

  const unitCostDec = totalInputCostDec.div(actualYieldDec);
  const outputUnitCost = unitCostDec.isZero()
    ? "0.0000000000"
    : quantizeDecimal(unitCostDec, UNIT_COST_SCALE);

  return {
    outcome: "PRODUCED",
    totalInputCost,
    expectedYieldQty,
    actualYieldQty,
    yieldVarianceQty,
    outputUnitCost,
    productionLoss: "0.000000",
  };
}

/**
 * Applies the output receipt (`PRODUCTION_IN`) onto the output item's balance (T09)
 * or produces ZERO output movement when `actualYieldQty === 0` (T10 failed batch).
 * Preserves exact `totalInputCost` residual in `signedBookValue` (e.g. Rp24,600.000000 for 900 ml).
 */
export function applyProductionOutputReceipt(
  input: ProductionOutputReceiptInput,
): ProductionOutputReceiptResult {
  const valuation = computeProductionBatchValuation({
    totalInputCost: input.totalInputCost,
    expectedYieldQty: input.expectedYieldQty,
    actualYieldQty: input.actualYieldQty,
  });

  if (valuation.outcome === "FAILED_LOSS") {
    return {
      valuation,
      outputMovement: null,
      nextOutputBalance: input.outputBalance,
    };
  }

  const outputMovement = applyNormalReceipt({
    balance: input.outputBalance,
    receiptQty: valuation.actualYieldQty,
    receiptTotalCost: valuation.totalInputCost,
  });

  return {
    valuation,
    outputMovement,
    nextOutputBalance: outputMovement.nextBalance,
  };
}

export { DomainCalculationError, QUANTITY_SCALE, quantizeDecimal, UNIT_COST_SCALE, VALUE_SCALE };
