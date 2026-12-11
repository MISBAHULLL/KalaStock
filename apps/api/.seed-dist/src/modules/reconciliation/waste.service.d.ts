import { type CreateWasteRecordRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
export interface WasteRecordView {
    readonly id: string;
    readonly itemId: string;
    readonly qty: string;
    readonly reason: string;
    readonly notes: string | null;
    readonly effectiveAt: string;
    readonly status: string;
    readonly inventoryTransactionId: string | null;
}
export interface PostWasteRecordResult {
    readonly record: WasteRecordView;
    readonly posting: PostInventoryResult;
}
export declare class WasteService {
    private readonly prisma;
    private readonly inventoryDomain;
    private readonly recipesService;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService, recipesService: RecipesService);
    /**
     * Posts a waste or internal-use record atomically (FR-WASTE-001..009, T26):
     * - STOCKED item -> direct WASTE_OUT / INTERNAL_USE_OUT
     * - MAKE_TO_ORDER item -> expands published recipe at `effectiveAt` into STOCKED leaves (FR-WASTE-006)
     * - Never creates negative stock (FR-WASTE-005 -> 422 INSUFFICIENT_STOCK)
     */
    postWasteRecord(tenant: TenantContext, idempotencyKey: string, input: CreateWasteRecordRequest): Promise<PostWasteRecordResult>;
    listWasteRecords(tenant: TenantContext): Promise<readonly WasteRecordView[]>;
    private toView;
}
//# sourceMappingURL=waste.service.d.ts.map