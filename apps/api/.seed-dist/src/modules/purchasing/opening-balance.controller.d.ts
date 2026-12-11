import { type PostOpeningBalanceRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { OpeningBalanceService } from "./opening-balance.service";
export declare class OpeningBalanceController {
    private readonly openingBalanceService;
    constructor(openingBalanceService: OpeningBalanceService);
    postOpeningBalance(req: AuthenticatedRequest, idempotencyKey: string | undefined, body: PostOpeningBalanceRequest): Promise<import("../inventory/inventory-domain.service").PostInventoryResult>;
}
//# sourceMappingURL=opening-balance.controller.d.ts.map