import { KalaDecimal, type DecimalValue } from "./index";
import { parseStrictDecimal } from "./inventory-valuation";
import { DomainCalculationError, QUANTITY_SCALE, quantizeDecimal } from "./unit-conversion";

export const MAX_BOM_EXPANSION_DEPTH = 5;
export const MAX_BOM_VISITED_NODES = 10_000;

export type BomFulfillmentMode = "STOCKED" | "MAKE_TO_ORDER";

export interface BomIngredientNode {
  readonly componentItemId: string;
  readonly netQty: string;
  readonly wastePct: string;
}

export interface BomRecipeNode {
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly fulfillmentMode: BomFulfillmentMode;
  readonly yieldQty: string;
  readonly ingredients: readonly BomIngredientNode[];
}

export interface BomLeafRequirement {
  readonly itemId: string;
  readonly qty: string;
}

export interface BomResolutionTraceEntry {
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly depth: number;
  readonly requiredOutputQty: string;
}

export interface BomResolutionResult {
  readonly leaves: readonly BomLeafRequirement[];
  readonly trace: readonly BomResolutionTraceEntry[];
}

export interface BomGraphValidationErrorDetails {
  readonly path?: readonly string[];
  readonly depth?: number;
}

export class BomGraphError extends DomainCalculationError {
  constructor(
    code: "CIRCULAR_RECIPE" | "RECIPE_DEPTH_EXCEEDED" | "RECIPE_NOT_FOUND",
    message: string,
    public readonly details: BomGraphValidationErrorDetails = {},
  ) {
    super(code, message);
    this.name = "BomGraphError";
  }
}

/**
 * Computes gross ingredient quantity from net quantity and standard waste percentage (T05):
 *   gross = net / (1 - wastePct / 100)
 * Rejects wastePct < 0 or wastePct >= 100.
 */
export function computeGrossIngredientQty(netQty: string, wastePct: string): DecimalValue {
  const net = parseStrictDecimal(netQty, "netQty");
  const waste = parseStrictDecimal(wastePct, "wastePct");

  if (net.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Net quantity resep harus lebih dari nol.");
  }
  if (waste.lt(0) || waste.gte(100)) {
    throw new DomainCalculationError(
      "INVALID_WASTE_PCT",
      "Persentase waste harus >= 0 dan < 100.",
    );
  }

  const retentionFactor = new KalaDecimal(1).minus(waste.div(100));
  return net.div(retentionFactor);
}

export function validateRecipeGraph(
  rootItemId: string,
  recipeByOutputItem: ReadonlyMap<string, BomRecipeNode>,
): void {
  let visitedNodes = 0;

  function dfs(currentItemId: string, depth: number, path: readonly string[]): void {
    visitedNodes += 1;
    if (visitedNodes > MAX_BOM_VISITED_NODES) {
      throw new BomGraphError("RECIPE_DEPTH_EXCEEDED", "Graph resep melebihi batas maksimum node.");
    }

    const recipe = recipeByOutputItem.get(currentItemId);
    if (!recipe) {
      return;
    }

    for (const ing of recipe.ingredients) {
      const nextId = ing.componentItemId;
      const nextPath = [...path, nextId];

      if (path.includes(nextId)) {
        throw new BomGraphError(
          "CIRCULAR_RECIPE",
          `Siklus resep terdeteksi: ${nextPath.join(" -> ")}`,
          { path: nextPath },
        );
      }

      if (recipeByOutputItem.has(nextId)) {
        const nextDepth = depth + 1;
        if (nextDepth > MAX_BOM_EXPANSION_DEPTH) {
          throw new BomGraphError(
            "RECIPE_DEPTH_EXCEEDED",
            `Kedalaman sub-resep melebihi batas maksimal ${MAX_BOM_EXPANSION_DEPTH}.`,
            { depth: nextDepth, path: nextPath },
          );
        }
        dfs(nextId, nextDepth, nextPath);
      }
    }
  }

  dfs(rootItemId, 0, [rootItemId]);
}
/**
 * Resolves leaf STOCKED ingredient consumption for a sale or production order (SDD §9 & T08 / AC-004).
 * - Sales mode (`expandRootIfStocked = false`): stops immediately at any STOCKED item.
 * - Production mode (`expandRootIfStocked = true`): expands root STOCKED output recipe once,
 *   then stops at intermediate STOCKED components.
 */
export function resolveBomConsumption(
  rootItemId: string,
  requiredOutputQty: string,
  itemModes: ReadonlyMap<string, BomFulfillmentMode>,
  recipeByOutputItem: ReadonlyMap<string, BomRecipeNode>,
  options: { readonly expandRootIfStocked?: boolean } = {},
): BomResolutionResult {
  const rootQty = parseStrictDecimal(requiredOutputQty, "requiredOutputQty");
  if (rootQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas output harus lebih dari nol.");
  }

  const leafTotals = new Map<string, DecimalValue>();
  const trace: BomResolutionTraceEntry[] = [];
  let visited = 0;

  function addLeaf(itemId: string, qty: DecimalValue): void {
    const existing = leafTotals.get(itemId) ?? new KalaDecimal(0);
    leafTotals.set(itemId, existing.plus(qty));
  }

  function expand(itemId: string, neededQty: DecimalValue, path: readonly string[], depth: number): void {
    visited += 1;
    if (visited > MAX_BOM_VISITED_NODES) {
      throw new BomGraphError("RECIPE_DEPTH_EXCEEDED", "Ekspansi BOM melebihi batas node.");
    }

    const mode = itemModes.get(itemId) ?? "STOCKED";
    const shouldStopAtStocked = mode === "STOCKED" && !(depth === 0 && options.expandRootIfStocked === true);
    if (shouldStopAtStocked) {
      addLeaf(itemId, neededQty);
      return;
    }

    if (depth > MAX_BOM_EXPANSION_DEPTH) {
      throw new BomGraphError(
        "RECIPE_DEPTH_EXCEEDED",
        `Kedalaman ekspansi BOM melebihi ${MAX_BOM_EXPANSION_DEPTH}.`,
        { depth, path },
      );
    }

    const recipe = recipeByOutputItem.get(itemId);
    if (!recipe) {
      throw new BomGraphError(
        "RECIPE_NOT_FOUND",
        `Resep aktif tidak ditemukan untuk item ${itemId}.`,
        { path },
      );
    }

    const yieldQty = parseStrictDecimal(recipe.yieldQty, "yieldQty");
    if (yieldQty.lte(0)) {
      throw new DomainCalculationError("INVALID_YIELD", "Yield resep harus lebih dari nol.");
    }

    trace.push({
      recipeId: recipe.recipeId,
      outputItemId: itemId,
      depth,
      requiredOutputQty: quantizeDecimal(neededQty, QUANTITY_SCALE),
    });

    for (const ing of recipe.ingredients) {
      if (path.includes(ing.componentItemId)) {
        throw new BomGraphError(
          "CIRCULAR_RECIPE",
          `Siklus resep terdeteksi: ${[...path, ing.componentItemId].join(" -> ")}`,
          { path: [...path, ing.componentItemId] },
        );
      }

      const grossPerYield = computeGrossIngredientQty(ing.netQty, ing.wastePct);
      const componentNeeded = grossPerYield.mul(neededQty).div(yieldQty);
      const nextMode = itemModes.get(ing.componentItemId) ?? "STOCKED";

      if (nextMode === "STOCKED") {
        addLeaf(ing.componentItemId, componentNeeded);
      } else {
        expand(ing.componentItemId, componentNeeded, [...path, ing.componentItemId], depth + 1);
      }
    }
  }

  expand(rootItemId, rootQty, [rootItemId], 0);

  const leaves: BomLeafRequirement[] = Array.from(leafTotals.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([itemId, qty]) => ({
      itemId,
      qty: quantizeDecimal(qty, QUANTITY_SCALE),
    }));

  return { leaves, trace };
}
