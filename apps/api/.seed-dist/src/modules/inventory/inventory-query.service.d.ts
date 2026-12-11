import { type CursorPage } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { type ReconciliationDiscrepancy } from "./inventory-reconciliation";
export interface ReconciliationReport {
    readonly outletId: string;
    readonly checkedItems: number;
    readonly isConsistent: boolean;
    readonly discrepancies: readonly ReconciliationDiscrepancy[];
}
export declare class InventoryQueryService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    /**
     * Read-only ledger reconciliation check (FR-INV-012 / T40).
     * Flags any mismatch between `outlet_item_stocks` and `SUM(stock_movements)` without silent auto-repair.
     */
    reconcileOutletLedger(tenant: TenantContext): Promise<ReconciliationReport>;
    listBalances(tenant: TenantContext, options?: {
        readonly cursor?: bigint;
        readonly limit?: number;
    }): Promise<CursorPage<Record<string, unknown>>>;
    listMovements(tenant: TenantContext, options?: {
        readonly itemId?: bigint;
        readonly cursor?: bigint;
        readonly limit?: number;
    }): Promise<CursorPage<Record<string, unknown>>>;
}
//# sourceMappingURL=inventory-query.service.d.ts.map