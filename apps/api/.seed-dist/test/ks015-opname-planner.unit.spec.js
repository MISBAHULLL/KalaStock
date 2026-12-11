"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const reconciliation_helpers_1 = require("../src/modules/reconciliation/reconciliation.helpers");
describe("KS-015 Unit 1: Stock Opname Variance & Cost Basis Planner (FR-COUNT-004..011, T27)", () => {
    it("T27: rejects blank/null physicalQty and accepts 0 as valid empty shelf count", () => {
        expect(() => (0, reconciliation_helpers_1.planStockCountAdjustments)([
            {
                itemId: 1n,
                baselineQty: "100.000000",
                baselineVersion: 2n,
                physicalQty: null,
                approvedUnitCost: null,
                currentAvgUnitCost: "20.0000000000",
                lastKnownCost: "20.0000000000",
            },
        ])).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
        const zeroShelf = (0, reconciliation_helpers_1.planStockCountAdjustments)([
            {
                itemId: 1n,
                baselineQty: "100.000000",
                baselineVersion: 2n,
                physicalQty: "0",
                approvedUnitCost: null,
                currentAvgUnitCost: "20.0000000000",
                lastKnownCost: "20.0000000000",
            },
        ]);
        expect(zeroShelf.previews[0]).toEqual({
            itemId: "1",
            baselineQty: "100.000000",
            physicalQty: "0.000000",
            varianceQty: "-100.000000",
            adjustmentDirection: "OUT",
        });
        expect(zeroShelf.postingLines).toEqual([
            {
                itemId: 1n,
                direction: "OUT",
                movementType: "COUNT_ADJUSTMENT_OUT",
                qty: "100.000000",
            },
        ]);
        expect(zeroShelf.expectedVersions.get(1n)).toBe(2n);
    });
    it("plans zero-variance (NONE), negative variance (OUT), and positive variance (IN) with cost basis priority", () => {
        const plan = (0, reconciliation_helpers_1.planStockCountAdjustments)([
            {
                itemId: 30n,
                baselineQty: "450.000000",
                baselineVersion: 5n,
                physicalQty: "450",
                approvedUnitCost: null,
                currentAvgUnitCost: "20.0000000000",
                lastKnownCost: "20.0000000000",
            },
            {
                itemId: 10n,
                baselineQty: "-50.000000",
                baselineVersion: 3n,
                physicalQty: "50",
                approvedUnitCost: "25.0000000000",
                currentAvgUnitCost: null,
                lastKnownCost: "20.0000000000",
            },
        ]);
        // Sorted ascending by itemId: 10n then 30n
        expect(plan.previews.map((p) => p.itemId)).toEqual(["10", "30"]);
        expect(plan.previews[0]?.varianceQty).toBe("100.000000");
        expect(plan.previews[1]?.adjustmentDirection).toBe("NONE");
        expect(plan.postingLines).toEqual([
            {
                itemId: 10n,
                direction: "IN",
                movementType: "COUNT_ADJUSTMENT_IN",
                qty: "100.000000",
                totalCost: "2500.000000",
            },
        ]);
    });
    it("rejects positive opname variance with 422 COST_BASIS_REQUIRED when no approved/WMA/lastKnown cost exists", () => {
        expect(() => (0, reconciliation_helpers_1.planStockCountAdjustments)([
            {
                itemId: 99n,
                baselineQty: "0.000000",
                baselineVersion: 0n,
                physicalQty: "10",
                approvedUnitCost: null,
                currentAvgUnitCost: null,
                lastKnownCost: null,
            },
        ])).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.COST_BASIS_REQUIRED, statusCode: 422 }));
    });
});
//# sourceMappingURL=ks015-opname-planner.unit.spec.js.map