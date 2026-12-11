import { type CreateProductionBatchRequest, type PostProductionBatchRequest } from "@kalastock/contracts";
import type { ProductionOutcome } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
export interface ProductionBatchInputView {
    readonly id: string;
    readonly itemId: string;
    readonly consumedQty: string;
    readonly unitCostSnapshot?: string | null;
    readonly totalCost?: string | null;
}
export interface ProductionBatchView {
    readonly id: string;
    readonly recipeId: string;
    readonly outputItemId: string;
    readonly expectedYieldQty: string;
    readonly actualYieldQty: string | null;
    readonly totalCost?: string | null;
    readonly status: string;
    readonly producedAt: string;
    readonly inventoryTransactionId: string | null;
    readonly inputs: readonly ProductionBatchInputView[];
}
export interface PostProductionBatchResult {
    readonly batch: ProductionBatchView;
    readonly outcome: ProductionOutcome;
    readonly yieldVarianceQty: string;
    readonly outputUnitCost?: string | null;
    readonly productionLoss?: string;
    readonly posting: PostInventoryResult;
}
export declare class ProductionService {
    private readonly prisma;
    private readonly inventoryDomain;
    private readonly recipesService;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService, recipesService: RecipesService);
    createDraft(tenant: TenantContext, input: CreateProductionBatchRequest): Promise<ProductionBatchView>;
    /**
     * Atomically posts a production batch through InventoryDomainService (T09, T10, T21, T22):
     * - Acquires deterministic row locks across all input items + output item
     * - Validates locked input balances (T22: rejects 422 INSUFFICIENT_STOCK and rolls back atomically)
     * - Posts PRODUCTION_OUT for every input and (if actualYieldQty > 0) PRODUCTION_IN with exact input cost total (T09)
     * - When actualYieldQty = 0 (T10 failed batch), consumes inputs as loss and creates NO PRODUCTION_IN
     */
    postBatch(tenant: TenantContext, batchId: bigint, idempotencyKey: string, input: PostProductionBatchRequest): Promise<PostProductionBatchResult>;
    listBatches(tenant: TenantContext): Promise<readonly ProductionBatchView[]>;
    private toView;
}
//# sourceMappingURL=production.service.d.ts.map