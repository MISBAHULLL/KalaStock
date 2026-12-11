import { ERROR_CODES, type WasteReason } from "@kalastock/contracts";
import { KalaDecimal, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine } from "../inventory/inventory-domain.service";
export interface StockCountPlanInputItem {
    readonly itemId: bigint;
    readonly baselineQty: string;
    readonly baselineVersion: bigint;
    readonly physicalQty: string | null;
    readonly approvedUnitCost: string | null;
    readonly currentAvgUnitCost: string | null;
    readonly lastKnownCost: string | null;
}
export interface StockCountVariancePreview {
    readonly itemId: string;
    readonly baselineQty: string;
    readonly physicalQty: string;
    readonly varianceQty: string;
    readonly adjustmentDirection: "IN" | "OUT" | "NONE";
}
export interface PlannedStockCountResult {
    readonly previews: readonly StockCountVariancePreview[];
    readonly postingLines: readonly InventoryPostingLine[];
    readonly expectedVersions: ReadonlyMap<bigint, bigint>;
    readonly snapshotHash: string;
}
export declare function computeApprovedSnapshotHash(items: readonly StockCountPlanInputItem[]): string;
export declare function planStockCountAdjustments(items: readonly StockCountPlanInputItem[]): PlannedStockCountResult;
export interface WasteLeafRequirement {
    readonly itemId: bigint;
    readonly qty: string;
}
export declare function buildWastePostingLines(reason: WasteReason, leaves: readonly WasteLeafRequirement[]): InventoryPostingLine[];
export { DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE };
//# sourceMappingURL=reconciliation.helpers.d.ts.map