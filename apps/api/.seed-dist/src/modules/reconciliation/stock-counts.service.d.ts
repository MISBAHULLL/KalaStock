import { type ApproveStockCountRequest, type CreateStockCountRequest, type SubmitStockCountLinesRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
import { type StockCountVariancePreview } from "./reconciliation.helpers";
export interface StockCountItemView {
    readonly id: string;
    readonly itemId: string;
    readonly baselineQty: string;
    readonly baselineVersion: string;
    readonly physicalQty: string | null;
    readonly reason: string | null;
    readonly approvedUnitCost?: string | null;
}
export interface StockCountView {
    readonly id: string;
    readonly status: string;
    readonly approvedBy: string | null;
    readonly approvedSnapshotHash: string | null;
    readonly inventoryTransactionId: string | null;
    readonly createdAt: string;
    readonly items: readonly StockCountItemView[];
}
export interface ApproveStockCountResult {
    readonly session: StockCountView;
    readonly previews: readonly StockCountVariancePreview[];
    readonly posting: PostInventoryResult | null;
}
export declare class StockCountsService {
    private readonly prisma;
    private readonly inventoryDomain;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService);
    /**
     * Creates a Stock Opname session capturing exact `baselineQty` and `baselineVersion` (FR-COUNT-001..003).
     */
    createSession(tenant: TenantContext, input: CreateStockCountRequest): Promise<StockCountView>;
    /**
     * Submits physical counts ("0" valid, blank invalid per T27) onto a DRAFT opname session.
     */
    submitCounts(tenant: TenantContext, countId: bigint, input: SubmitStockCountLinesRequest): Promise<StockCountView>;
    /**
     * Approves and posts a Stock Opname session atomically (FR-COUNT-008..011, T26, T27, T36):
     * - Requires `correction.approve` permission (T36)
     * - Rejects blank physical counts (T27) and missing cost basis on positive variances
     * - Enforces locked `baselineVersion === currentVersion` check (T27 -> 409 STOCK_COUNT_CONFLICT)
     * - Automatically settles negative stock deficits when positive adjustment occurs (FR-COUNT-011)
     */
    approveAndPost(tenant: TenantContext, countId: bigint, idempotencyKey: string, input: ApproveStockCountRequest, correlationId?: string): Promise<ApproveStockCountResult>;
    getSession(tenant: TenantContext, countId: bigint): Promise<StockCountView>;
    private toView;
}
//# sourceMappingURL=stock-counts.service.d.ts.map