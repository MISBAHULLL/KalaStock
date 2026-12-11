import { type CreateSalesRefundRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface SalesRefundView {
    readonly id: string;
    readonly salesOrderId: string;
    readonly amount: string;
    readonly reason: string;
    readonly actorId: string;
    readonly postedAt: string;
}
export interface PostSalesRefundResult {
    readonly refund: SalesRefundView;
    readonly totalRefunded: string;
    readonly effectiveNetRevenueAfterRefunds: string;
    readonly inventoryReturned: false;
}
export declare class SalesRefundsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    /**
     * Records a revenue-only refund after preparation (T28 / PRD §7):
     * - Adjusts effective net revenue via `sales_refunds`
     * - NEVER returns stock to inventory or mutates `stock_movements` / `original_cogs`
     * - Appends immutable `audit_logs` record atomically
     */
    postRefund(tenant: TenantContext, salesOrderId: bigint, input: CreateSalesRefundRequest, correlationId?: string): Promise<PostSalesRefundResult>;
    listRefunds(tenant: TenantContext, salesOrderId: bigint): Promise<readonly SalesRefundView[]>;
}
//# sourceMappingURL=sales-refunds.service.d.ts.map