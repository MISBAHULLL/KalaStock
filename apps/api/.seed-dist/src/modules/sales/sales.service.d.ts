import type { Prisma } from "@prisma/client";
import { type PostManualSaleRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService } from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
export interface SalesConsumptionView {
    readonly id: string;
    readonly itemId: string;
    readonly qty: string;
    readonly coveredQty: string;
    readonly knownCost?: string;
    readonly originalCost?: string | null;
    readonly costStatus: string;
}
export interface SalesOrderItemView {
    readonly id: string;
    readonly itemId: string | null;
    readonly isNonStock: boolean;
    readonly qtySold: string;
    readonly unitPrice: string;
    readonly discount: string;
    readonly recipeId: string | null;
    readonly originalCogs?: string | null;
    readonly consumptions: readonly SalesConsumptionView[];
}
export interface SalesOrderView {
    readonly id: string;
    readonly sourceSystem: string;
    readonly externalReceiptNo: string;
    readonly canonicalReceiptKey: string;
    readonly fingerprint: string;
    readonly soldAt: string;
    readonly postedAt: string | null;
    readonly status: string;
    readonly costingStatus: string;
    readonly grossRevenue: string;
    readonly discount: string;
    readonly netRevenue: string;
    readonly originalCogs?: string | null;
    readonly knownCogs?: string;
    readonly inventoryTransactionId: string | null;
    readonly items: readonly SalesOrderItemView[];
}
export interface PostManualSaleResult {
    readonly idempotentReplay: boolean;
    readonly order: SalesOrderView;
}
export declare class SalesService {
    private readonly prisma;
    private readonly inventoryDomain;
    private readonly recipesService;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService, recipesService: RecipesService);
    /**
     * Posts a manual (or normalized POS) sale atomically (T08, T11, T15, T19, T21, T23, T24, T45):
     * - Validates duplicate canonical receipt key vs fingerprint (T17)
     * - Resolves event-time recipes at `soldAt` (T23) and stops at STOCKED boundaries (T08)
     * - Executes atomic `SALE_OUT` movements via InventoryDomainService (negative stock allowed for valid sales only!)
     * - Persists `sales_orders`, `sales_order_items`, `sales_item_consumptions`, `recipe_resolution_traces`,
     *   and whenever deficit > 0: `stock_anomalies` + `negative_stock_deficits` in the EXACT SAME transaction!
     */
    postManualSale(tenant: TenantContext, idempotencyKey: string, input: PostManualSaleRequest, options?: {
        readonly afterPersistHook?: (tx: Prisma.TransactionClient) => Promise<void>;
    }): Promise<PostManualSaleResult>;
    listSalesOrders(tenant: TenantContext): Promise<readonly SalesOrderView[]>;
    getSalesOrderById(tenant: TenantContext, orderId: bigint): Promise<SalesOrderView>;
    private toView;
}
//# sourceMappingURL=sales.service.d.ts.map