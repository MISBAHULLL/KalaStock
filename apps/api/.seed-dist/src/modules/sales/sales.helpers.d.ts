import { ERROR_CODES, type SalesOrderLineInput } from "@kalastock/contracts";
import { DISPLAY_AMOUNT_SCALE, KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE, type CostStatus } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
export interface ConsumptionCostSnapshot {
    readonly knownCost: string;
    readonly originalCost: string | null;
    readonly costStatus: CostStatus;
}
export interface SalesOrderRollup {
    readonly grossRevenue: string;
    readonly discount: string;
    readonly netRevenue: string;
    readonly knownCogs: string;
    readonly originalCogs: string | null;
    readonly costingStatus: CostStatus;
}
/**
 * Normalizes an external receipt number into a deterministic canonical key (SDD §5 & T17).
 */
export declare function buildCanonicalReceiptKey(externalReceiptNo: string): string;
/**
 * Computes a deterministic SHA-256 receipt fingerprint across canonicalized receipt content (T17, T18).
 * Preserves duplicate legitimate lines while remaining stable regardless of line insertion order.
 */
export declare function computeReceiptFingerprint(input: {
    readonly outletId: bigint;
    readonly sourceSystem: string;
    readonly canonicalReceiptKey: string;
    readonly soldAt: Date;
    readonly items: readonly SalesOrderLineInput[];
}): string;
export declare function computeSalesOrderTotalsAndCostingStatus(lines: readonly SalesOrderLineInput[], consumptions: readonly ConsumptionCostSnapshot[]): SalesOrderRollup;
export declare function computeSalesOrderItemOriginalCogs(consumptionsForLine: readonly ConsumptionCostSnapshot[]): string | null;
export { DISPLAY_AMOUNT_SCALE, DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE };
//# sourceMappingURL=sales.helpers.d.ts.map