"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectEffectiveRecipesAt = selectEffectiveRecipesAt;
exports.buildComponentCostBasisMap = buildComponentCostBasisMap;
function selectEffectiveRecipesAt(recipes, eventTime) {
    const targetMs = eventTime.getTime();
    const effective = new Map();
    for (const recipe of recipes) {
        const startsAtOrBefore = recipe.effectiveFrom.getTime() <= targetMs;
        const endsAfter = recipe.effectiveTo === null || targetMs < recipe.effectiveTo.getTime();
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
function buildComponentCostBasisMap(stocks, costReferences) {
    const latestRefByItem = new Map();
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
    const stockByItem = new Map();
    const allItemIds = new Set();
    for (const stock of stocks) {
        stockByItem.set(stock.itemId, stock);
        allItemIds.add(stock.itemId);
    }
    for (const itemId of latestRefByItem.keys()) {
        allItemIds.add(itemId);
    }
    const basisMap = new Map();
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
//# sourceMappingURL=recipes.helpers.js.map