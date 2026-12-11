import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { InventoryQueryService } from "./inventory-query.service";
export declare class InventoryController {
    private readonly inventoryQueryService;
    constructor(inventoryQueryService: InventoryQueryService);
    listBalances(req: AuthenticatedRequest, rawCursor?: string, rawLimit?: string): Promise<import("@kalastock/contracts").CursorPage<Record<string, unknown>>>;
    listMovements(req: AuthenticatedRequest, rawItemId?: string, rawCursor?: string, rawLimit?: string): Promise<import("@kalastock/contracts").CursorPage<Record<string, unknown>>>;
    reconcile(req: AuthenticatedRequest): Promise<import("./inventory-query.service").ReconciliationReport>;
}
//# sourceMappingURL=inventory.controller.d.ts.map