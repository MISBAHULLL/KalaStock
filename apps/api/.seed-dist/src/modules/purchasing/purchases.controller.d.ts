import { type CreatePurchaseDraftRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { PurchasesService } from "./purchases.service";
export declare class PurchasesController {
    private readonly purchasesService;
    constructor(purchasesService: PurchasesService);
    listPurchases(req: AuthenticatedRequest): Promise<{
        items: readonly import("./purchases.service").PurchaseView[];
    }>;
    createDraft(req: AuthenticatedRequest, body: CreatePurchaseDraftRequest): Promise<import("./purchases.service").PurchaseView>;
    postReceipt(req: AuthenticatedRequest, rawId: string, idempotencyKey: string | undefined): Promise<import("./purchases.service").PostPurchaseReceiptResult>;
}
//# sourceMappingURL=purchases.controller.d.ts.map