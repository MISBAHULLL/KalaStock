import type { BomFulfillmentMode, BomRecipeNode, ComponentCostBasis } from "@kalastock/domain";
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
export declare function selectEffectiveRecipesAt(recipes: readonly PublishedRecipeIntervalRecord[], eventTime: Date): Map<string, BomRecipeNode>;
export declare function buildComponentCostBasisMap(stocks: readonly OutletStockCostRecord[], costReferences: readonly ItemCostReferenceRecord[]): Map<string, ComponentCostBasis>;
//# sourceMappingURL=recipes.helpers.d.ts.map