import { type CreateRecipeDraftRequest, type PublishRecipeRequest, type UpdateRecipeDraftRequest } from "@kalastock/contracts";
import { type BomResolutionResult, type RecipeCostCompleteness, type RecipeMarginMetrics, type ResolvedComponentCost } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface RecipeView {
    readonly id: string;
    readonly outputItemId: string;
    readonly version: number;
    readonly yieldQty: string;
    readonly status: string;
    readonly effectiveFrom: string | null;
    readonly effectiveTo: string | null;
    readonly ingredients: readonly {
        readonly id: string;
        readonly componentItemId: string;
        readonly netQty: string;
        readonly wastePct: string;
    }[];
}
export interface RecipeCostComponentView extends ResolvedComponentCost {
    readonly sku: string;
    readonly name: string;
    readonly baseUnit: string;
}
export interface RecipeCostEstimateView {
    readonly readOnly: true;
    readonly recipeId: string;
    readonly recipeVersion: number;
    readonly recipeStatus: string;
    readonly outputItemId: string;
    readonly outputItemSku: string;
    readonly outputItemName: string;
    readonly outputBaseUnit: string;
    readonly asOf: string;
    readonly yieldQty: string;
    readonly costCompleteness: RecipeCostCompleteness;
    readonly totalBatchCost: string | null;
    readonly unitCost: string | null;
    readonly unitCostDisplay: string | null;
    readonly margin: RecipeMarginMetrics;
    readonly components: readonly RecipeCostComponentView[];
    readonly missingItemIds: readonly string[];
}
export declare class RecipesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createDraft(tenant: TenantContext, input: CreateRecipeDraftRequest): Promise<RecipeView>;
    updateDraft(tenant: TenantContext, recipeId: bigint, input: UpdateRecipeDraftRequest): Promise<RecipeView>;
    /**
     * Publishes a recipe version under an organization-level row lock (SDD §6 & T06)
     * so concurrent circular publications cannot race past cycle/depth validation.
     */
    publishRecipe(tenant: TenantContext, recipeId: bigint, input: PublishRecipeRequest): Promise<RecipeView>;
    /**
     * Resolves leaf STOCKED consumption at a specific `eventTime` (sold_at / produced_at) — T08 & T23.
     */
    resolveConsumptionAtEventTime(tenant: TenantContext, outputItemId: bigint, requiredQty: string, eventTime: Date, options?: {
        readonly expandRootIfStocked?: boolean;
    }): Promise<BomResolutionResult>;
    listRecipes(tenant: TenantContext): Promise<readonly RecipeView[]>;
    /**
     * Read-only current recipe cost & margin estimator (FR-COST-002..006, T08, T32, T36, T38).
     * Works on both DRAFT (recipe builder preview) and PUBLISHED recipes with ZERO inventory mutation.
     * Requires `cost.read` permission (defense-in-depth alongside controller `@RequirePermissions`).
     */
    estimateRecipeCost(tenant: TenantContext, recipeId: bigint, asOf?: Date): Promise<RecipeCostEstimateView>;
    private toView;
}
//# sourceMappingURL=recipes.service.d.ts.map