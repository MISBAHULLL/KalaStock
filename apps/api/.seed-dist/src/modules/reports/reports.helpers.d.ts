export interface InventoryReportRowInput {
    readonly currentQty: string;
    readonly reorderPointQty: string;
    readonly signedBookValue: string;
}
export interface InventoryReportTotals {
    readonly totalItems: number;
    readonly positiveItemCount: number;
    readonly lowStockItemCount: number;
    readonly negativeItemCount: number;
    /** Sum of positive signedBookValue (6 dp string), or null when `canReadCost` is false (T36). */
    readonly positiveStockValue: string | null;
    /** Sum of |negative signedBookValue| (6 dp string), or null when `canReadCost` is false (T36). */
    readonly negativeDeficitValue: string | null;
}
export declare function summarizeInventoryReportTotals(rows: readonly InventoryReportRowInput[], canReadCost: boolean): InventoryReportTotals;
//# sourceMappingURL=reports.helpers.d.ts.map