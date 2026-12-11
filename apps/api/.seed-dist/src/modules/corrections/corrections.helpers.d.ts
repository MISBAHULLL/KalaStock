import { ERROR_CODES } from "@kalastock/contracts";
import { DISPLAY_AMOUNT_SCALE, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine } from "../inventory/inventory-domain.service";
export interface OriginalMovementForReversal {
    readonly id: bigint;
    readonly itemId: bigint;
    readonly movementType: string;
    readonly qtyDelta: string;
    readonly valueDelta: string;
    readonly sequence: bigint;
    readonly hasSubsequentMovementsOnItem: boolean;
}
export interface ReversalSafetyContext {
    readonly originalTransactionId: bigint;
    readonly movements: readonly OriginalMovementForReversal[];
    readonly alreadyReversed: boolean;
    readonly hasSettlementAsReceipt: boolean;
    readonly hasDeficitOrSettlementAsSale: boolean;
}
export interface ReversalSafetyAssessment {
    readonly isSafe: boolean;
    readonly blockingReasons: readonly string[];
    readonly compensatingLines: readonly InventoryPostingLine[];
}
export declare function computeCorrectionSnapshotHash(originalTransactionId: bigint, compensatingLines: readonly InventoryPostingLine[]): string;
export declare function evaluateReversalSafety(context: ReversalSafetyContext): ReversalSafetyAssessment;
export interface ValidatedRefundTotals {
    readonly refundAmount: string;
    readonly totalRefundedAfter: string;
    readonly effectiveNetRevenueAfterRefunds: string;
}
export declare function validateSalesRefundAmount(netRevenue: string, alreadyRefundedTotal: string, requestedAmount: string): ValidatedRefundTotals;
export { DISPLAY_AMOUNT_SCALE, DomainException, ERROR_CODES, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE, };
//# sourceMappingURL=corrections.helpers.d.ts.map