import type {
  BomFulfillmentMode,
  BomRecipeNode,
  ComponentCostBasis,
} from "@kalastock/domain";

export interface PublishedRecipeIntervalRecord {
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly fulfillmentMode: BomFulfillmentMode;
  readonly yieldQty: string;
  readonly effectiveFrom: Date;
  readonly effectiveTo: Date | null;
  readonly ingredients: readonly {
    readonly componentItemId: string;
    readonly netQty: string;
    readonly wastePct: string;
  }[];
}

export interface OutletStockCostRecord {
  readonly itemId: string;
  readonly currentQty: string;
  readonly avgUnitCost: string | null;
  readonly lastKnownCost: string | null;
  readonly hasPriorMovement: boolean;
}

export interface ItemCostReferenceRecord {
  readonly id: string;
  readonly itemId: string;
  readonly unitCost: string;
  readonly effectiveAt: Date;
}

export function selectEffectiveRecipesAt(
  recipes: readonly PublishedRecipeIntervalRecord[],
  eventTime: Date,
): Map<string, BomRecipeNode> {
  const targetMs = eventTime.getTime();
  const effective = new Map<string, BomRecipeNode>();

  for (const recipe of recipes) {
    const startsAtOrBefore = recipe.effectiveFrom.getTime() <= targetMs;
    const endsAfter =
      recipe.effectiveTo === null || targetMs < recipe.effectiveTo.getTime();

    if (startsAtOrBefore && endsAfter) {
      effective.set(recipe.outputItemId, {
        recipeId: recipe.recipeId,
        outputItemId: recipe.outputItemId,
        fulfillmentMode: recipe.fulfillmentMode,
        yieldQty: recipe.yieldQty,
        ingredients: recipe.ingredients,
      });
    }
  }

  return effective;
}

export function buildComponentCostBasisMap(
  stocks: readonly OutletStockCostRecord[],
  costReferences: readonly ItemCostReferenceRecord[],
): Map<string, ComponentCostBasis> {
  const latestRefByItem = new Map<string, ItemCostReferenceRecord>();

  for (const ref of costReferences) {
    const prev = latestRefByItem.get(ref.itemId);
    if (!prev) {
      latestRefByItem.set(ref.itemId, ref);
      continue;
    }

    const refTime = ref.effectiveAt.getTime();
    const prevTime = prev.effectiveAt.getTime();
    if (refTime > prevTime || (refTime === prevTime && BigInt(ref.id) > BigInt(prev.id))) {
      latestRefByItem.set(ref.itemId, ref);
    }
  }

  const stockByItem = new Map<string, OutletStockCostRecord>();
  const allItemIds = new Set<string>();

  for (const stock of stocks) {
    stockByItem.set(stock.itemId, stock);
    allItemIds.add(stock.itemId);
  }
  for (const itemId of latestRefByItem.keys()) {
    allItemIds.add(itemId);
  }

  const basisMap = new Map<string, ComponentCostBasis>();
  for (const itemId of allItemIds) {
    const stock = stockByItem.get(itemId);
    const latestRef = latestRefByItem.get(itemId);

    basisMap.set(itemId, {
      currentQty: stock ? stock.currentQty : "0.000000",
      avgUnitCost: stock ? stock.avgUnitCost : null,
      lastKnownCost: stock && stock.hasPriorMovement ? stock.lastKnownCost : null,
      costReferenceUnitCost: latestRef ? latestRef.unitCost : null,
    });
  }

  return basisMap;
}

