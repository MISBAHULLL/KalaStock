import { type CreateProductionBatchRequest, type PostProductionBatchRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { ProductionService } from "./production.service";
export declare class ProductionController {
    private readonly productionService;
    constructor(productionService: ProductionService);
    listBatches(req: AuthenticatedRequest): Promise<{
        items: readonly import("./production.service").ProductionBatchView[];
    }>;
    createDraft(req: AuthenticatedRequest, body: CreateProductionBatchRequest): Promise<import("./production.service").ProductionBatchView>;
    postBatch(req: AuthenticatedRequest, rawId: string, idempotencyKey: string | undefined, body: PostProductionBatchRequest): Promise<import("./production.service").PostProductionBatchResult>;
}
//# sourceMappingURL=production.controller.d.ts.map