import { type CreatePurchaseDraftRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
export interface PurchaseWarning {
    readonly code: string;
    readonly message: string;
}
export interface PurchaseView {
    readonly id: string;
    readonly supplierId: string | null;
    readonly supplierName: string | null;
    readonly invoiceNo: string | null;
    readonly receivedAt: string;
    readonly status: string;
    readonly inventoryTransactionId: string | null;
    readonly items: readonly Record<string, unknown>[];
    readonly warnings: readonly PurchaseWarning[];
}
export interface PostPurchaseReceiptResult {
    readonly purchaseId: string;
    readonly status: "POSTED";
    readonly posting: PostInventoryResult;
}
export declare class PurchasesService {
    private readonly prisma;
    private readonly inventoryDomain;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService);
    createDraft(tenant: TenantContext, input: CreatePurchaseDraftRequest): Promise<PurchaseView>;
    postReceipt(tenant: TenantContext, purchaseId: bigint, idempotencyKey: string): Promise<PostPurchaseReceiptResult>;
    listPurchases(tenant: TenantContext): Promise<readonly PurchaseView[]>;
}
//# sourceMappingURL=purchases.service.d.ts.map