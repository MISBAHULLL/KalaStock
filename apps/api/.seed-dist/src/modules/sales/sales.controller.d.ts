import { type PostManualSaleRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { SalesService } from "./sales.service";
export declare class SalesController {
    private readonly salesService;
    constructor(salesService: SalesService);
    listSalesOrders(req: AuthenticatedRequest): Promise<{
        items: readonly import("./sales.service").SalesOrderView[];
    }>;
    getSalesOrder(req: AuthenticatedRequest, rawId: string): Promise<import("./sales.service").SalesOrderView>;
    postManualSale(req: AuthenticatedRequest, idempotencyKey: string | undefined, body: PostManualSaleRequest): Promise<import("./sales.service").PostManualSaleResult>;
}
//# sourceMappingURL=sales.controller.d.ts.map