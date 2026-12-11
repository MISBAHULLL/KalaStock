import { Prisma } from "@prisma/client";
import { type CostStatus, type CreatedDeficitPlan } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export type InventoryPostingLine = {
    readonly itemId: bigint;
    readonly direction: "IN";
    readonly movementType: string;
    readonly qty: string;
    readonly totalCost: string;
    readonly reversalOfId?: bigint;
} | {
    readonly itemId: bigint;
    readonly direction: "OUT";
    readonly movementType: string;
    readonly qty: string;
    readonly reversalOfId?: bigint;
} | {
    readonly itemId: bigint;
    readonly direction: "IN_FROM_OUTFLOW_TOTAL";
    readonly movementType: string;
    readonly qty: string;
} | {
    readonly itemId: bigint;
    readonly direction: "SALE_OUT";
    readonly movementType: "SALE_OUT";
    readonly qty: string;
};
export interface PostInventoryCommand {
    readonly operation: string;
    readonly idempotencyKey: string;
    readonly effectiveAt: Date;
    readonly lines: readonly InventoryPostingLine[];
    /**
     * Optional optimistic-lock version expectations checked AFTER acquiring FOR UPDATE locks
     * (FR-COUNT-009 / T27: rejects stale opname baseline with 409 STOCK_COUNT_CONFLICT).
     */
    readonly expectedVersions?: ReadonlyMap<bigint, bigint>;
    readonly beforeCommitHook?: (tx: Prisma.TransactionClient, inventoryTransactionId: bigint, postedMovements: readonly PostedMovementSummary[]) => Promise<void>;
}
export interface SaleAllocationSummary {
    readonly coveredQty: string;
    readonly deficitQty: string;
    readonly knownCogs: string;
    readonly originalCogs: string | null;
    readonly costStatus: CostStatus;
    readonly deficitRecord: CreatedDeficitPlan | null;
}
export interface PostedMovementSummary {
    readonly id: string;
    readonly itemId: string;
    readonly movementType: string;
    readonly qtyDelta: string;
    readonly valueDelta: string;
    readonly balanceAfter: string;
    readonly valueAfter: string;
    readonly unitCostSnapshot: string | null;
    readonly costStatus: CostStatus;
    readonly sequence: string;
    readonly saleAllocation?: SaleAllocationSummary;
}
export interface PostInventoryResult {
    readonly inventoryTransactionId: string;
    readonly idempotentReplay: boolean;
    readonly postedAt: string;
    readonly movements: readonly PostedMovementSummary[];
}
/**
 * Authoritative Inventory Domain Service (AGENTS.md & SDD §6).
 * Sole authorized writer for `inventory_transactions`, `stock_movements`, and `outlet_item_stocks`.
 */
export declare class InventoryDomainService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    postMovements(tenant: TenantContext, command: PostInventoryCommand): Promise<PostInventoryResult>;
    private executePostingTransaction;
}
//# sourceMappingURL=inventory-domain.service.d.ts.map