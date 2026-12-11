import { type CreateCostReferenceRequest, type CreateItemRequest, type CreateUnitConversionRequest, type UpdateItemRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { CatalogService } from "./catalog.service";
export declare class CatalogController {
    private readonly catalogService;
    constructor(catalogService: CatalogService);
    listItems(req: AuthenticatedRequest, search?: string, isActive?: string): Promise<{
        items: readonly import("./catalog.service").CatalogItemView[];
    }>;
    createItem(req: AuthenticatedRequest, body: CreateItemRequest): Promise<import("./catalog.service").CatalogItemView>;
    updateItem(req: AuthenticatedRequest, rawId: string, body: UpdateItemRequest): Promise<import("./catalog.service").CatalogItemView>;
    createUnitConversion(req: AuthenticatedRequest, rawId: string, body: CreateUnitConversionRequest): Promise<import("./catalog.service").UnitConversionView>;
    setCostReference(req: AuthenticatedRequest, rawId: string, body: CreateCostReferenceRequest): Promise<import("./catalog.service").CostReferenceView>;
}
//# sourceMappingURL=catalog.controller.d.ts.map