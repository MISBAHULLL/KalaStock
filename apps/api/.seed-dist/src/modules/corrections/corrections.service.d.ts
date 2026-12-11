import { type ApproveCorrectionRequest, type CreateCorrectionRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
export interface CorrectionRequestView {
    readonly id: string;
    readonly originalTransactionId: string;
    readonly status: string;
    readonly reason: string;
    readonly requestedBy: string;
    readonly approvedBy: string | null;
    readonly approvedSnapshotHash: string | null;
    readonly correctionTransactionId: string | null;
    readonly createdAt: string;
}
export interface CreateCorrectionRequestResult {
    readonly request: CorrectionRequestView;
    readonly isSafe: boolean;
    readonly blockingReasons: readonly string[];
    readonly plannedMovementCount: number;
}
export interface ApproveCorrectionRequestResult {
    readonly request: CorrectionRequestView;
    readonly posting: PostInventoryResult;
}
export declare class CorrectionsService {
    private readonly prisma;
    private readonly inventoryDomain;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService);
    /**
     * Creates a correction request for a posted inventory transaction (FR-ADJ-001..004, T29):
     * - Evaluates downstream settlement & movement impact
     * - Routes unsafe reversals directly to `MANUAL_REVIEW_REQUIRED` with ZERO mutation (T29)
     */
    createRequest(tenant: TenantContext, input: CreateCorrectionRequest, correlationId?: string): Promise<CreateCorrectionRequestResult>;
    /**
     * Approves and posts compensating reversal movements (FR-ADJ-005..009, T29, T36, T40):
     * - Requires `correction.approve` permission (T36)
     * - Freshly re-evaluates downstream safety: if unsafe (e.g. settled after request),
     *   routes to `MANUAL_REVIEW_REQUIRED`, makes ZERO mutation, and throws 422 ADJUSTMENT_REVIEW_REQUIRED (T29)!
     * - If safe, appends linked compensating movements (`reversal_of_id`) preserving original ledger rows (FR-ADJ-006/007).
     */
    approveRequest(tenant: TenantContext, requestId: bigint, idempotencyKey: string, input: ApproveCorrectionRequest, correlationId?: string): Promise<ApproveCorrectionRequestResult>;
    listRequests(tenant: TenantContext): Promise<readonly CorrectionRequestView[]>;
    private assessTransactionSafety;
    private toView;
}
//# sourceMappingURL=corrections.service.d.ts.map