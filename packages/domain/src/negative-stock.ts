import { KalaDecimal, type DecimalValue } from "./index";
import {
  applyPositiveOutflow,
  parseStrictDecimal,
  VALUE_SCALE,
  type StockBalanceState,
} from "./inventory-valuation";
import {
  DomainCalculationError,
  QUANTITY_SCALE,
  quantizeDecimal,
  UNIT_COST_SCALE,
} from "./unit-conversion";

export type CostStatus = "FINAL" | "PROVISIONAL" | "UNCOSTED";

export interface CreatedDeficitPlan {
  readonly originalQty: string;
  readonly remainingQty: string;
  readonly provisionalUnitCost: string | null;
  readonly remainingProvisionalValue: string;
}

export interface SaleConsumptionInput {
  readonly balance: StockBalanceState;
  readonly requiredQty: string;
}

export interface SaleConsumptionResult {
  readonly qtyDelta: string;
  readonly valueDelta: string;
  readonly coveredQty: string;
  readonly deficitQty: string;
  readonly knownCogs: string;
  readonly originalCogs: string | null;
  readonly costStatus: CostStatus;
  readonly deficitRecord: CreatedDeficitPlan | null;
  readonly nextBalance: StockBalanceState;
}

/**
 * Resolves the provisional unit cost reference for a sale deficit:
 * prefers the current positive WMA if stock was just exhausted, otherwise falls back to `lastKnownCost`.
 * Returns `null` when no cost basis exists (UNCOSTED per SDD §8 & AC-016).
 */
export function resolveDeficitReferenceCost(
  balance: StockBalanceState,
  coveredUnitCost: string | null,
): string | null {
  if (balance.lastKnownCost !== null) {
    return quantizeDecimal(
      parseStrictDecimal(balance.lastKnownCost, "lastKnownCost"),
      UNIT_COST_SCALE,
    );
  }
  if (coveredUnitCost !== null) {
    return quantizeDecimal(parseStrictDecimal(coveredUnitCost, "coveredUnitCost"), UNIT_COST_SCALE);
  }
  return null;
}

export function applySaleConsumption(input: SaleConsumptionInput): SaleConsumptionResult {
  const currentQty = parseStrictDecimal(input.balance.currentQty, "currentQty");
  const currentValue = parseStrictDecimal(input.balance.signedBookValue, "signedBookValue");
  const requiredQty = parseStrictDecimal(input.requiredQty, "requiredQty").toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );

  if (requiredQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas konsumsi harus lebih dari nol.");
  }

  if (currentQty.gte(requiredQty)) {
    const out = applyPositiveOutflow({
      balance: input.balance,
      outflowQty: quantizeDecimal(requiredQty, QUANTITY_SCALE),
    });
    const knownCogs = quantizeDecimal(
      parseStrictDecimal(out.valueDelta, "valueDelta").abs(),
      VALUE_SCALE,
    );

    return {
      qtyDelta: out.qtyDelta,
      valueDelta: out.valueDelta,
      coveredQty: quantizeDecimal(requiredQty, QUANTITY_SCALE),
      deficitQty: quantizeDecimal(new KalaDecimal(0), QUANTITY_SCALE),
      knownCogs,
      originalCogs: knownCogs,
      costStatus: "FINAL",
      deficitRecord: null,
      nextBalance: out.nextBalance,
    };
  }

  const coveredQty = currentQty.gt(0) ? currentQty : new KalaDecimal(0);
  const deficitQty = requiredQty
    .minus(coveredQty)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);

  let coveredCost = new KalaDecimal(0);
  let coveredUnitCost: string | null = null;
  if (coveredQty.gt(0)) {
    coveredCost = currentValue;
    coveredUnitCost = quantizeDecimal(currentValue.div(coveredQty), UNIT_COST_SCALE);
  }

  const provisionalUnitCost = resolveDeficitReferenceCost(input.balance, coveredUnitCost);

  let deficitValue: DecimalValue;
  let costStatus: CostStatus;
  let knownCogsDecimal: DecimalValue;
  let originalCogs: string | null;

  if (provisionalUnitCost !== null) {
    deficitValue = deficitQty
      .mul(new KalaDecimal(provisionalUnitCost))
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    costStatus = "PROVISIONAL";
    knownCogsDecimal = coveredCost.plus(deficitValue);
    originalCogs = quantizeDecimal(knownCogsDecimal, VALUE_SCALE);
  } else {
    deficitValue = new KalaDecimal(0);
    costStatus = "UNCOSTED";
    knownCogsDecimal = coveredCost;
    originalCogs = null;
  }

  const totalBookOutflow = coveredCost
    .plus(deficitValue)
    .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

  const valueDelta = totalBookOutflow.isZero()
    ? quantizeDecimal(new KalaDecimal(0), VALUE_SCALE)
    : quantizeDecimal(totalBookOutflow.neg(), VALUE_SCALE);

  const nextQty = currentQty
    .minus(requiredQty)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextValue = currentValue
    .minus(totalBookOutflow)
    .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

  const deficitQtyStr = quantizeDecimal(deficitQty, QUANTITY_SCALE);

  return {
    qtyDelta: quantizeDecimal(requiredQty.neg(), QUANTITY_SCALE),
    valueDelta,
    coveredQty: quantizeDecimal(coveredQty, QUANTITY_SCALE),
    deficitQty: deficitQtyStr,
    knownCogs: quantizeDecimal(knownCogsDecimal, VALUE_SCALE),
    originalCogs,
    costStatus,
    deficitRecord: {
      originalQty: deficitQtyStr,
      remainingQty: deficitQtyStr,
      provisionalUnitCost,
      remainingProvisionalValue: quantizeDecimal(deficitValue, VALUE_SCALE),
    },
    nextBalance: {
      currentQty: quantizeDecimal(nextQty, QUANTITY_SCALE),
      signedBookValue: quantizeDecimal(nextValue, VALUE_SCALE),
      avgUnitCost: null,
      lastKnownCost: provisionalUnitCost ?? input.balance.lastKnownCost,
    },
  };
}

export { applyPositiveOutflow, KalaDecimal, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, UNIT_COST_SCALE, VALUE_SCALE };
export type { DecimalValue };
