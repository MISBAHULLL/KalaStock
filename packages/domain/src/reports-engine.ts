import { KalaDecimal } from "./index";
import { parseStrictDecimal, VALUE_SCALE } from "./inventory-valuation";
import {
  calculateRecipeCurrentCost,
  DISPLAY_AMOUNT_SCALE,
  DISPLAY_PERCENT_SCALE,
  type ComponentCostBasis,
  type RecipeCostEstimate,
  type RecipeCostEstimateInput,
} from "./recipe-costing";
import { quantizeDecimal, UNIT_COST_SCALE } from "./unit-conversion";

export type ReportMarginStatus = "FINAL" | "PROVISIONAL" | "UNCOSTED" | "NOT_APPLICABLE";

export type ReportCostCompleteness = "COMPLETE" | "PROVISIONAL" | "INCOMPLETE";

export interface ReportSalesOrderInput {
  readonly id: string;
  readonly netRevenue: string;
  readonly originalCogs: string | null;
  readonly knownCogs: string;
  readonly costingStatus: "FINAL" | "PROVISIONAL" | "UNCOSTED";
}

export interface ReportRefundInput {
  readonly salesOrderId: string;
  readonly amount: string;
}

export interface ReportCostAdjustmentInput {
  readonly id: string;
  readonly amount: string;
  readonly postedAt: Date;
}

export interface ProfitabilityReportInput {
  readonly orders: readonly ReportSalesOrderInput[];
  readonly refunds: readonly ReportRefundInput[];
  readonly costAdjustments: readonly ReportCostAdjustmentInput[];
  readonly mode: "ORIGINAL" | "ADJUSTED";
  /** Optional historical cutoff (FR-REPORT-015): only adjustments with postedAt <= cutoffAt are included. */
  readonly cutoffAt?: Date;
}

export interface ProfitabilityReportSummary {
  readonly mode: "ORIGINAL" | "ADJUSTED";
  readonly cutoffAt: string | null;
  readonly orderCount: number;
  readonly finalOrderCount: number;
  readonly provisionalOrderCount: number;
  readonly uncostedOrderCount: number;
  readonly costCompleteness: ReportCostCompleteness;
  readonly grossNetSales: string;
  readonly totalRefunds: string;
  readonly effectiveNetRevenue: string;
  /** Immutable sum of posting-time original COGS (null if any order is UNCOSTED). */
  readonly originalCogs: string | null;
  /** Always-available known original COGS subtotal even when some orders are UNCOSTED. */
  readonly knownOriginalCogs: string;
  /** Sum of cost_adjustments within cutoffAt (may be negative per T43). */
  readonly costAdjustmentsTotal: string;
  /** Original COGS + costAdjustmentsTotal (null if any order is UNCOSTED). */
  readonly adjustedCogs: string | null;
  /** Always-available known COGS + adjustments subtotal. */
  readonly knownAdjustedCogs: string;
  /** Selected COGS based on `mode` ("ORIGINAL" vs "ADJUSTED"), or null if UNCOSTED. */
  readonly selectedCogs: string | null;
  readonly marginStatus: ReportMarginStatus;
  /** Ingredient margin = effectiveNetRevenue - selectedCogs (null when UNCOSTED or NOT_APPLICABLE). */
  readonly ingredientMargin: string | null;
  readonly ingredientMarginPct: string | null;
  readonly foodCostPct: string | null;
}

/**
 * Computes Original vs Adjusted COGS, cost completeness, and Ingredient Margin strictly per
 * docs/SDD.md §13, FR-REPORT-002..015, T24, and T32 (zero JS Number arithmetic).
 */
export function computeProfitabilityReport(
  input: ProfitabilityReportInput,
): ProfitabilityReportSummary {
  let grossNetSales = new KalaDecimal(0);
  let knownOriginalCogs = new KalaDecimal(0);
  let originalCogsSum = new KalaDecimal(0);
  let finalOrderCount = 0;
  let provisionalOrderCount = 0;
  let uncostedOrderCount = 0;

  for (const order of input.orders) {
    grossNetSales = grossNetSales.plus(parseStrictDecimal(order.netRevenue, "netRevenue"));
    knownOriginalCogs = knownOriginalCogs.plus(parseStrictDecimal(order.knownCogs, "knownCogs"));

    if (order.costingStatus === "UNCOSTED" || order.originalCogs === null) {
      uncostedOrderCount += 1;
    } else {
      originalCogsSum = originalCogsSum.plus(parseStrictDecimal(order.originalCogs, "originalCogs"));
      if (order.costingStatus === "PROVISIONAL") {
        provisionalOrderCount += 1;
      } else {
        finalOrderCount += 1;
      }
    }
  }

  let totalRefunds = new KalaDecimal(0);
  for (const refund of input.refunds) {
    totalRefunds = totalRefunds.plus(parseStrictDecimal(refund.amount, "refund.amount"));
  }

  const effectiveNetRevenue = grossNetSales.minus(totalRefunds);

  let costAdjustmentsTotal = new KalaDecimal(0);
  for (const adj of input.costAdjustments) {
    if (input.cutoffAt && adj.postedAt.getTime() > input.cutoffAt.getTime()) {
      continue;
    }
    costAdjustmentsTotal = costAdjustmentsTotal.plus(parseStrictDecimal(adj.amount, "adjustment.amount"));
  }

  const hasUncosted = uncostedOrderCount > 0;
  const hasProvisional = provisionalOrderCount > 0;

  const costCompleteness: ReportCostCompleteness = hasUncosted
    ? "INCOMPLETE"
    : hasProvisional
      ? "PROVISIONAL"
      : "COMPLETE";

  const knownAdjustedCogs = knownOriginalCogs.plus(costAdjustmentsTotal);
  const originalCogsDec = hasUncosted ? null : originalCogsSum;
  const adjustedCogsDec = hasUncosted ? null : originalCogsSum.plus(costAdjustmentsTotal);
  const selectedCogsDec = input.mode === "ORIGINAL" ? originalCogsDec : adjustedCogsDec;

  let marginStatus: ReportMarginStatus;
  let ingredientMargin: string | null = null;
  let ingredientMarginPct: string | null = null;
  let foodCostPct: string | null = null;

  if (effectiveNetRevenue.lte(0)) {
    // T32: Zero (or non-positive) revenue -> margin percentage is NOT_APPLICABLE ("N/A")
    marginStatus = "NOT_APPLICABLE";
  } else if (hasUncosted || selectedCogsDec === null) {
    // T32: Uncosted orders make final margin unavailable (never misreport as 100%!)
    marginStatus = "UNCOSTED";
  } else {
    marginStatus = hasProvisional ? "PROVISIONAL" : "FINAL";
    const marginDec = effectiveNetRevenue.minus(selectedCogsDec);
    const foodPctDec = selectedCogsDec.div(effectiveNetRevenue).times(100);
    const marginPctDec = marginDec.div(effectiveNetRevenue).times(100);

    ingredientMargin = quantizeDecimal(marginDec, DISPLAY_AMOUNT_SCALE);
    foodCostPct = quantizeDecimal(foodPctDec, DISPLAY_PERCENT_SCALE);
    ingredientMarginPct = quantizeDecimal(marginPctDec, DISPLAY_PERCENT_SCALE);
  }

  return {
    mode: input.mode,
    cutoffAt: input.cutoffAt ? input.cutoffAt.toISOString() : null,
    orderCount: input.orders.length,
    finalOrderCount,
    provisionalOrderCount,
    uncostedOrderCount,
    costCompleteness,
    grossNetSales: quantizeDecimal(grossNetSales, DISPLAY_AMOUNT_SCALE),
    totalRefunds: quantizeDecimal(totalRefunds, DISPLAY_AMOUNT_SCALE),
    effectiveNetRevenue: quantizeDecimal(effectiveNetRevenue, DISPLAY_AMOUNT_SCALE),
    originalCogs: originalCogsDec ? quantizeDecimal(originalCogsDec, VALUE_SCALE) : null,
    knownOriginalCogs: quantizeDecimal(knownOriginalCogs, VALUE_SCALE),
    costAdjustmentsTotal: quantizeDecimal(costAdjustmentsTotal, VALUE_SCALE),
    adjustedCogs: adjustedCogsDec ? quantizeDecimal(adjustedCogsDec, VALUE_SCALE) : null,
    knownAdjustedCogs: quantizeDecimal(knownAdjustedCogs, VALUE_SCALE),
    selectedCogs: selectedCogsDec ? quantizeDecimal(selectedCogsDec, VALUE_SCALE) : null,
    marginStatus,
    ingredientMargin,
    ingredientMarginPct,
    foodCostPct,
  };
}

export interface CostSimulationOverride {
  readonly itemId: string;
  readonly unitCost: string;
}

export interface RecipeCostSimulationInput {
  readonly baselineInput: RecipeCostEstimateInput;
  readonly sellingPriceOverride?: string | null;
  readonly ingredientCostOverrides: readonly CostSimulationOverride[];
}

export interface RecipeCostSimulationResult {
  readonly readOnly: true;
  readonly baseline: RecipeCostEstimate;
  readonly simulated: RecipeCostEstimate;
  readonly unitCostDelta: string | null;
  readonly unitCostDisplayDelta: string | null;
  readonly ingredientMarginDelta: string | null;
  readonly foodCostPctDelta: string | null;
  readonly appliedOverrideItemIds: readonly string[];
}

/**
 * Pure read-only What-If Cost Simulator (FR-COST-010, FR-COST-011, T38).
 * Never mutates inventory, recipes, or cost references — returns baseline vs hypothetical deltas.
 */
export function simulateRecipeCost(
  input: RecipeCostSimulationInput,
): RecipeCostSimulationResult {
  const baseline = calculateRecipeCurrentCost(input.baselineInput);

  const overriddenMap = new Map<string, ComponentCostBasis>(input.baselineInput.costBasisByItemId);
  const appliedOverrideItemIds: string[] = [];

  for (const ov of input.ingredientCostOverrides) {
    const validatedCost = quantizeDecimal(
      parseStrictDecimal(ov.unitCost, `override(${ov.itemId}).unitCost`),
      UNIT_COST_SCALE,
    );
    appliedOverrideItemIds.push(ov.itemId);
    // Inject hypothetical cost as ACTUAL_WMA with positive qty so simulator evaluates cleanly
    overriddenMap.set(ov.itemId, {
      currentQty: "1.000000",
      avgUnitCost: validatedCost,
      lastKnownCost: validatedCost,
      costReferenceUnitCost: validatedCost,
    });
  }

  const nextSellingPrice =
    input.sellingPriceOverride !== undefined
      ? input.sellingPriceOverride
      : input.baselineInput.sellingPrice;

  const simulated = calculateRecipeCurrentCost({
    yieldQty: input.baselineInput.yieldQty,
    leaves: input.baselineInput.leaves,
    costBasisByItemId: overriddenMap,
    sellingPrice: nextSellingPrice,
  });

  const unitCostDelta =
    baseline.unitCost !== null && simulated.unitCost !== null
      ? quantizeDecimal(
          new KalaDecimal(simulated.unitCost).minus(baseline.unitCost),
          UNIT_COST_SCALE,
        )
      : null;

  const unitCostDisplayDelta =
    baseline.unitCostDisplay !== null && simulated.unitCostDisplay !== null
      ? quantizeDecimal(
          new KalaDecimal(simulated.unitCostDisplay).minus(baseline.unitCostDisplay),
          DISPLAY_AMOUNT_SCALE,
        )
      : null;

  const ingredientMarginDelta =
    baseline.margin.ingredientMargin !== null && simulated.margin.ingredientMargin !== null
      ? quantizeDecimal(
          new KalaDecimal(simulated.margin.ingredientMargin).minus(
            baseline.margin.ingredientMargin,
          ),
          DISPLAY_AMOUNT_SCALE,
        )
      : null;

  const foodCostPctDelta =
    baseline.margin.foodCostPct !== null && simulated.margin.foodCostPct !== null
      ? quantizeDecimal(
          new KalaDecimal(simulated.margin.foodCostPct).minus(baseline.margin.foodCostPct),
          DISPLAY_PERCENT_SCALE,
        )
      : null;

  return {
    readOnly: true,
    baseline,
    simulated,
    unitCostDelta,
    unitCostDisplayDelta,
    ingredientMarginDelta,
    foodCostPctDelta,
    appliedOverrideItemIds,
  };
}
