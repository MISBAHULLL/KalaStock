import { KalaDecimal, type DecimalValue } from "./index";
import { parseStrictDecimal, VALUE_SCALE } from "./inventory-valuation";
import type { BomLeafRequirement } from "./recipe-bom";
import {
  DomainCalculationError,
  QUANTITY_SCALE,
  quantizeDecimal,
  UNIT_COST_SCALE,
} from "./unit-conversion";

export const DISPLAY_AMOUNT_SCALE = 2;
export const DISPLAY_PERCENT_SCALE = 2;

export type CostBasisSource =
  | "ACTUAL_WMA"
  | "LAST_KNOWN_COST"
  | "COST_REFERENCE"
  | "MISSING";

export type RecipeCostCompleteness =
  | "COMPLETE_ACTUAL"
  | "ESTIMATED"
  | "INCOMPLETE";

export type RecipeMarginStatus =
  | "ACTUAL"
  | "ESTIMATED"
  | "UNCOSTED"
  | "NOT_APPLICABLE";

export interface ComponentCostBasis {
  readonly currentQty: string;
  readonly avgUnitCost: string | null;
  readonly lastKnownCost: string | null;
  readonly costReferenceUnitCost: string | null;
}

export interface ResolvedComponentCost {
  readonly itemId: string;
  readonly requiredQty: string;
  readonly unitCost: string | null;
  readonly lineCost: string | null;
  readonly source: CostBasisSource;
  readonly isEstimated: boolean;
}

export interface RecipeMarginMetrics {
  readonly marginStatus: RecipeMarginStatus;
  readonly sellingPrice: string | null;
  readonly ingredientMargin: string | null;
  readonly ingredientMarginPct: string | null;
  readonly foodCostPct: string | null;
}

export interface RecipeCostEstimateInput {
  readonly yieldQty: string;
  readonly leaves: readonly BomLeafRequirement[];
  readonly costBasisByItemId: ReadonlyMap<string, ComponentCostBasis>;
  readonly sellingPrice: string | null;
}

export interface RecipeCostEstimate {
  readonly yieldQty: string;
  readonly costCompleteness: RecipeCostCompleteness;
  readonly totalBatchCost: string | null;
  readonly unitCost: string | null;
  readonly unitCostDisplay: string | null;
  readonly margin: RecipeMarginMetrics;
  readonly components: readonly ResolvedComponentCost[];
  readonly missingItemIds: readonly string[];
}

/**
 * Resolves the read-only unit cost basis for a STOCKED leaf item without mutating stock (SDD §7, T34, T38):
 * 1. Positive stock (`currentQty > 0`) with non-null `avgUnitCost` -> `ACTUAL_WMA`
 *    (Note: a valid zero WMA `"0"` from a legitimate zero-cost receipt is distinct from `MISSING`!)
 * 2. Else non-null `lastKnownCost` -> `LAST_KNOWN_COST` (estimated)
 * 3. Else non-null `costReferenceUnitCost` -> `COST_REFERENCE` (estimated)
 * 4. Else -> `MISSING` (uncosted)
 *
 * Cost reference or last purchase price NEVER overrides an active positive WMA.
 */
export function resolveComponentUnitCost(basis?: ComponentCostBasis): {
  readonly unitCost: string | null;
  readonly source: CostBasisSource;
  readonly isEstimated: boolean;
} {
  if (!basis) {
    return { unitCost: null, source: "MISSING", isEstimated: false };
  }

  const currentQty = parseStrictDecimal(basis.currentQty, "currentQty");
  if (currentQty.gt(0) && basis.avgUnitCost !== null) {
    const wma = parseStrictDecimal(basis.avgUnitCost, "avgUnitCost");
    if (wma.lt(0)) {
      throw new DomainCalculationError("INVALID_COST", "avgUnitCost tidak boleh negatif.");
    }
    return {
      unitCost: quantizeDecimal(wma, UNIT_COST_SCALE),
      source: "ACTUAL_WMA",
      isEstimated: false,
    };
  }

  if (basis.lastKnownCost !== null) {
    const lastKnown = parseStrictDecimal(basis.lastKnownCost, "lastKnownCost");
    if (lastKnown.lt(0)) {
      throw new DomainCalculationError("INVALID_COST", "lastKnownCost tidak boleh negatif.");
    }
    return {
      unitCost: quantizeDecimal(lastKnown, UNIT_COST_SCALE),
      source: "LAST_KNOWN_COST",
      isEstimated: true,
    };
  }

  if (basis.costReferenceUnitCost !== null) {
    const refCost = parseStrictDecimal(basis.costReferenceUnitCost, "costReferenceUnitCost");
    if (refCost.lt(0)) {
      throw new DomainCalculationError("INVALID_COST", "costReferenceUnitCost tidak boleh negatif.");
    }
    return {
      unitCost: quantizeDecimal(refCost, UNIT_COST_SCALE),
      source: "COST_REFERENCE",
      isEstimated: true,
    };
  }

  return { unitCost: null, source: "MISSING", isEstimated: false };
}

export function calculateRecipeMarginMetrics(
  unitCost: string | null,
  sellingPrice: string | null,
  costCompleteness: RecipeCostCompleteness,
): RecipeMarginMetrics {
  let priceDec: DecimalValue | null = null;
  let formattedSellingPrice: string | null = null;

  if (sellingPrice !== null) {
    priceDec = parseStrictDecimal(sellingPrice, "sellingPrice");
    if (priceDec.lt(0)) {
      throw new DomainCalculationError(
        "INVALID_SELLING_PRICE",
        "sellingPrice tidak boleh negatif.",
      );
    }
    formattedSellingPrice = quantizeDecimal(priceDec, DISPLAY_AMOUNT_SCALE);
  }

  if (costCompleteness === "INCOMPLETE" || unitCost === null) {
    return {
      marginStatus: "UNCOSTED",
      sellingPrice: formattedSellingPrice,
      ingredientMargin: null,
      ingredientMarginPct: null,
      foodCostPct: null,
    };
  }

  if (priceDec === null || priceDec.lte(0)) {
    return {
      marginStatus: "NOT_APPLICABLE",
      sellingPrice: formattedSellingPrice,
      ingredientMargin: null,
      ingredientMarginPct: null,
      foodCostPct: null,
    };
  }

  const costDec = parseStrictDecimal(unitCost, "unitCost");
  if (costDec.lt(0)) {
    throw new DomainCalculationError("INVALID_COST", "unitCost tidak boleh negatif.");
  }

  const marginDec = priceDec.minus(costDec);
  const foodCostPctDec = costDec.div(priceDec).times(100);
  const marginPctDec = marginDec.div(priceDec).times(100);

  return {
    marginStatus: costCompleteness === "COMPLETE_ACTUAL" ? "ACTUAL" : "ESTIMATED",
    sellingPrice: formattedSellingPrice,
    ingredientMargin: quantizeDecimal(marginDec, DISPLAY_AMOUNT_SCALE),
    ingredientMarginPct: quantizeDecimal(marginPctDec, DISPLAY_PERCENT_SCALE),
    foodCostPct: quantizeDecimal(foodCostPctDec, DISPLAY_PERCENT_SCALE),
  };
}

/**
 * Pure read-only current recipe cost estimator (FR-COST-002..006, T08, T32, T38).
 * Never mutates inventory state or ledger.
 */
export function calculateRecipeCurrentCost(
  input: RecipeCostEstimateInput,
): RecipeCostEstimate {
  const yieldQty = parseStrictDecimal(input.yieldQty, "yieldQty");
  if (yieldQty.lte(0)) {
    throw new DomainCalculationError("INVALID_YIELD", "yieldQty resep harus lebih besar dari 0.");
  }

  const components: ResolvedComponentCost[] = [];
  const missingItemIds: string[] = [];
  let hasEstimated = false;
  let totalBatchCostAcc: DecimalValue = new KalaDecimal(0);

  for (const leaf of input.leaves) {
    const reqQty = parseStrictDecimal(leaf.qty, "leaf.qty");
    if (reqQty.lt(0)) {
      throw new DomainCalculationError("INVALID_QTY", "Kuantitas kebutuhan bahan tidak boleh negatif.");
    }

    const resolved = resolveComponentUnitCost(input.costBasisByItemId.get(leaf.itemId));
    if (resolved.source === "MISSING" || resolved.unitCost === null) {
      missingItemIds.push(leaf.itemId);
      components.push({
        itemId: leaf.itemId,
        requiredQty: quantizeDecimal(reqQty, QUANTITY_SCALE),
        unitCost: null,
        lineCost: null,
        source: "MISSING",
        isEstimated: false,
      });
      continue;
    }

    if (resolved.isEstimated) {
      hasEstimated = true;
    }

    const unitCostDec = parseStrictDecimal(resolved.unitCost, "resolved.unitCost");
    const lineCostDec = reqQty.times(unitCostDec);
    totalBatchCostAcc = totalBatchCostAcc.plus(lineCostDec);

    components.push({
      itemId: leaf.itemId,
      requiredQty: quantizeDecimal(reqQty, QUANTITY_SCALE),
      unitCost: resolved.unitCost,
      lineCost: quantizeDecimal(lineCostDec, VALUE_SCALE),
      source: resolved.source,
      isEstimated: resolved.isEstimated,
    });
  }

  if (missingItemIds.length > 0) {
    return {
      yieldQty: quantizeDecimal(yieldQty, QUANTITY_SCALE),
      costCompleteness: "INCOMPLETE",
      totalBatchCost: null,
      unitCost: null,
      unitCostDisplay: null,
      margin: calculateRecipeMarginMetrics(null, input.sellingPrice, "INCOMPLETE"),
      components,
      missingItemIds,
    };
  }

  const costCompleteness: RecipeCostCompleteness = hasEstimated
    ? "ESTIMATED"
    : "COMPLETE_ACTUAL";
  const unitCostDec = totalBatchCostAcc.div(yieldQty);
  const unitCost = quantizeDecimal(unitCostDec, UNIT_COST_SCALE);
  const unitCostDisplay = quantizeDecimal(unitCostDec, DISPLAY_AMOUNT_SCALE);
  const totalBatchCost = quantizeDecimal(totalBatchCostAcc, VALUE_SCALE);

  return {
    yieldQty: quantizeDecimal(yieldQty, QUANTITY_SCALE),
    costCompleteness,
    totalBatchCost,
    unitCost,
    unitCostDisplay,
    margin: calculateRecipeMarginMetrics(unitCost, input.sellingPrice, costCompleteness),
    components,
    missingItemIds: [],
  };
}
