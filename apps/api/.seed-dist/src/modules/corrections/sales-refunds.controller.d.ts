import { type CreateSalesRefundRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { SalesRefundsService } from "./sales-refunds.service";
export declare class SalesRefundsController {
    private readonly refundsService;
    constructor(refundsService: SalesRefundsService);
    listRefunds(req: AuthenticatedRequest, rawOrderId: string): Promise<{
        items: readonly import("./sales-refunds.service").SalesRefundView[];
    }>;
    postRefund(req: AuthenticatedRequest, rawOrderId: string, body: CreateSalesRefundRequest): Promise<import("./sales-refunds.service").PostSalesRefundResult>;
}
//# sourceMappingURL=sales-refunds.controller.d.ts.map