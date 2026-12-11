import { type CreateCostReferenceRequest, type CreateItemRequest, type CreateUnitConversionRequest, type UpdateItemRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface CatalogItemView {
    readonly id: string;
    readonly sku: string;
    readonly name: string;
    readonly itemType: string;
    readonly fulfillmentMode: string;
    readonly baseUnit: string;
    readonly isActive: boolean;
    readonly sellingPrice: string | null;
}
export interface UnitConversionView {
    readonly id: string;
    readonly itemId: string;
    readonly unitName: string;
    readonly toBaseMultiplier: string;
    readonly isActive: boolean;
}
export interface CostReferenceView {
    readonly id: string;
    readonly itemId: string;
    readonly unitCost: string;
    readonly reason: string;
    readonly effectiveAt: string;
}
export declare class CatalogService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createItem(tenant: TenantContext, input: CreateItemRequest): Promise<CatalogItemView>;
    listItems(tenant: TenantContext, filters?: {
        readonly search?: string;
        readonly isActive?: boolean;
    }): Promise<readonly CatalogItemView[]>;
    updateItem(tenant: TenantContext, itemId: bigint, input: UpdateItemRequest): Promise<CatalogItemView>;
    createUnitConversion(tenant: TenantContext, itemId: bigint, input: CreateUnitConversionRequest): Promise<UnitConversionView>;
    setCostReference(tenant: TenantContext, itemId: bigint, input: CreateCostReferenceRequest): Promise<CostReferenceView>;
}
//# sourceMappingURL=catalog.service.d.ts.map