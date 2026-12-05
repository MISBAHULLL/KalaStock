import type { BomFulfillmentMode, BomRecipeNode } from "@kalastock/domain";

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
