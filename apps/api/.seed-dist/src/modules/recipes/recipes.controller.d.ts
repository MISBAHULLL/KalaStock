import { type CreateRecipeDraftRequest, type PublishRecipeRequest, type UpdateRecipeDraftRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { RecipesService } from "./recipes.service";
export declare class RecipesController {
    private readonly recipesService;
    constructor(recipesService: RecipesService);
    listRecipes(req: AuthenticatedRequest): Promise<{
        items: readonly import("./recipes.service").RecipeView[];
    }>;
    estimateRecipeCost(req: AuthenticatedRequest, rawId: string, rawAsOf?: string): Promise<import("./recipes.service").RecipeCostEstimateView>;
    createDraft(req: AuthenticatedRequest, body: CreateRecipeDraftRequest): Promise<import("./recipes.service").RecipeView>;
    updateDraft(req: AuthenticatedRequest, rawId: string, body: UpdateRecipeDraftRequest): Promise<import("./recipes.service").RecipeView>;
    publishRecipe(req: AuthenticatedRequest, rawId: string, body: PublishRecipeRequest): Promise<import("./recipes.service").RecipeView>;
}
//# sourceMappingURL=recipes.controller.d.ts.map