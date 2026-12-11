import { KalaDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE } from "@kalastock/domain";
export interface BalanceProjectionSnapshot {
    readonly itemId: bigint;
    readonly currentQty: string;
    readonly signedBookValue: string;
}
export interface LedgerAggregateSnapshot {
    readonly itemId: bigint;
    readonly sumQtyDelta: string;
    readonly sumValueDelta: string;
}
export interface ReconciliationDiscrepancy {
    readonly itemId: string;
    readonly projectedQty: string;
    readonly ledgerQty: string;
    readonly qtyDiff: string;
    readonly projectedValue: string;
    readonly ledgerValue: string;
    readonly valueDiff: string;
}
export declare function detectLedgerDiscrepancies(projections: readonly BalanceProjectionSnapshot[], ledgerAggregates: readonly LedgerAggregateSnapshot[]): ReconciliationDiscrepancy[];
export { KalaDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE };
//# sourceMappingURL=inventory-reconciliation.d.ts.map