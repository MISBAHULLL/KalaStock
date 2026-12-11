"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const corrections_helpers_1 = require("../src/modules/corrections/corrections.helpers");
describe("KS-016 Unit 1: Authorized Correction Reversal Safety Evaluator (FR-ADJ-003/008, T29)", () => {
    it("allows safe reversal of a standalone WASTE_OUT via REVERSAL_IN linked by reversalOfId", () => {
        const res = (0, corrections_helpers_1.evaluateReversalSafety)({
            originalTransactionId: 100n,
            alreadyReversed: false,
            hasSettlementAsReceipt: false,
            hasDeficitOrSettlementAsSale: false,
            movements: [
                {
                    id: 501n,
                    itemId: 10n,
                    movementType: "WASTE_OUT",
                    qtyDelta: "-50.000000",
                    valueDelta: "-10000.000000",
                    sequence: 2n,
                    hasSubsequentMovementsOnItem: true, // OUT reversal restoring stock is safe!
                },
            ],
        });
        expect(res.isSafe).toBe(true);
        expect(res.blockingReasons).toEqual([]);
        expect(res.compensatingLines).toEqual([
            {
                itemId: 10n,
                direction: "IN",
                movementType: "REVERSAL_IN",
                qty: "50.000000",
                totalCost: "10000.000000",
                reversalOfId: 501n,
            },
        ]);
    });
    it("allows safe reversal of a fresh PURCHASE_IN with no subsequent movements via REVERSAL_OUT", () => {
        const res = (0, corrections_helpers_1.evaluateReversalSafety)({
            originalTransactionId: 101n,
            alreadyReversed: false,
            hasSettlementAsReceipt: false,
            hasDeficitOrSettlementAsSale: false,
            movements: [
                {
                    id: 502n,
                    itemId: 10n,
                    movementType: "PURCHASE_IN",
                    qtyDelta: "1000.000000",
                    valueDelta: "25000.000000",
                    sequence: 3n,
                    hasSubsequentMovementsOnItem: false,
                },
            ],
        });
        expect(res.isSafe).toBe(true);
        expect(res.compensatingLines).toEqual([
            {
                itemId: 10n,
                direction: "OUT",
                movementType: "REVERSAL_OUT",
                qty: "1000.000000",
                reversalOfId: 502n,
            },
        ]);
    });
    it("T29: blocks unsafe reversal after negative-stock settlement with ZERO compensating lines", () => {
        const res = (0, corrections_helpers_1.evaluateReversalSafety)({
            originalTransactionId: 102n,
            alreadyReversed: false,
            hasSettlementAsReceipt: true,
            hasDeficitOrSettlementAsSale: false,
            movements: [
                {
                    id: 503n,
                    itemId: 10n,
                    movementType: "PURCHASE_IN",
                    qtyDelta: "1000.000000",
                    valueDelta: "25000.000000",
                    sequence: 4n,
                    hasSubsequentMovementsOnItem: true,
                },
                {
                    id: 504n,
                    itemId: 10n,
                    movementType: "VALUE_ADJUSTMENT",
                    qtyDelta: "0.000000",
                    valueDelta: "-750.000000",
                    sequence: 5n,
                    hasSubsequentMovementsOnItem: false,
                },
            ],
        });
        expect(res.isSafe).toBe(false);
        expect(res.compensatingLines).toEqual([]);
        expect(res.blockingReasons).toContain("DOWNSTREAM_SETTLEMENT_EXISTS");
        expect(res.blockingReasons).toContain("CONTAINS_VALUE_ADJUSTMENT");
        expect(res.blockingReasons).toContain("DOWNSTREAM_MOVEMENTS_AFTER_RECEIPT");
    });
    it("T29: blocks already-reversed transactions and sales linked to negative-stock deficits/settlements", () => {
        const res = (0, corrections_helpers_1.evaluateReversalSafety)({
            originalTransactionId: 103n,
            alreadyReversed: true,
            hasSettlementAsReceipt: false,
            hasDeficitOrSettlementAsSale: true,
            movements: [
                {
                    id: 505n,
                    itemId: 10n,
                    movementType: "SALE_OUT",
                    qtyDelta: "-650.000000",
                    valueDelta: "-13000.000000",
                    sequence: 2n,
                    hasSubsequentMovementsOnItem: true,
                },
            ],
        });
        expect(res.isSafe).toBe(false);
        expect(res.compensatingLines).toEqual([]);
        expect(res.blockingReasons).toContain("ALREADY_REVERSED");
        expect(res.blockingReasons).toContain("DEFICIT_OR_SETTLEMENT_LINKED");
    });
});
//# sourceMappingURL=ks016-corrections-safety.unit.spec.js.map