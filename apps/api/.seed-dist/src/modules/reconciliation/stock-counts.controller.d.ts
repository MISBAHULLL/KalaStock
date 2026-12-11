import { type ApproveStockCountRequest, type CreateStockCountRequest, type SubmitStockCountLinesRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { StockCountsService } from "./stock-counts.service";
export declare class StockCountsController {
    private readonly stockCountsService;
    constructor(stockCountsService: StockCountsService);
    createSession(req: AuthenticatedRequest, body: CreateStockCountRequest): Promise<import("./stock-counts.service").StockCountView>;
    getSession(req: AuthenticatedRequest, rawId: string): Promise<import("./stock-counts.service").StockCountView>;
    submitCounts(req: AuthenticatedRequest, rawId: string, body: SubmitStockCountLinesRequest): Promise<import("./stock-counts.service").StockCountView>;
    approveAndPost(req: AuthenticatedRequest, rawId: string, idempotencyKey: string | undefined, body: ApproveStockCountRequest): Promise<import("./stock-counts.service").ApproveStockCountResult>;
}
//# sourceMappingURL=stock-counts.controller.d.ts.map