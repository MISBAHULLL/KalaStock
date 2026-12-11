import { ERROR_CODES } from "@kalastock/contracts";
import { parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, type ProductionBatchValuationResult } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine, PostedMovementSummary } from "../inventory/inventory-domain.service";
export interface ProductionInputToPost {
    readonly itemId: bigint;
    readonly consumedQty: string;
}
export interface PostedProductionSummary {
    readonly valuation: ProductionBatchValuationResult;
    readonly inputCostByItemId: ReadonlyMap<string, {
        readonly unitCostSnapshot: string | null;
        readonly totalCost: string;
    }>;
}
export declare function buildProductionPostingLines(inputs: readonly ProductionInputToPost[], outputItemId: bigint, actualYieldQty: string): InventoryPostingLine[];
/**
 * Summarizes posted `PRODUCTION_OUT` movements into exact input cost snapshots and
 * authoritative T09/T10 valuation metrics.
 */
export declare function summarizePostedProductionMovements(postedMovements: readonly PostedMovementSummary[], expectedYieldQty: string, actualYieldQty: string): PostedProductionSummary;
export { DomainException, ERROR_CODES, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal };
//# sourceMappingURL=production.helpers.d.ts.map