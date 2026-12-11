"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const purchasing_helpers_1 = require("../src/modules/purchasing/purchasing.helpers");
describe("KS-007 Unit 1: Purchasing Contracts & Opening Balance Line Builder", () => {
    it("validates createPurchaseDraftSchema requiring supplierId or supplierName (FR-PUR-001)", () => {
        expect(contracts_1.createPurchaseDraftSchema.safeParse({
            receivedAt: "2026-12-06T08:00:00+07:00",
            lines: [{ itemId: "9", quantity: "2", totalCost: "456000.00" }],
        }).success).toBe(false);
        expect(contracts_1.createPurchaseDraftSchema.safeParse({
            supplierName: "Toko Susu Jaya",
            receivedAt: "2026-12-06T08:00:00+07:00",
            lines: [{ itemId: "9", unitConversionId: "4", quantity: "2", totalCost: "456000.00" }],
        }).success).toBe(true);
        expect(contracts_1.postOpeningBalanceSchema.safeParse({
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [{ itemId: "9", quantity: "6000", totalCost: "120000.00" }],
        }).success).toBe(true);
    });
    it("buildOpeningBalanceLines maps valid STOCKED items to OPENING_IN posting lines", () => {
        const stockedIds = new Set([9n, 12n]);
        const lines = (0, purchasing_helpers_1.buildOpeningBalanceLines)([
            { itemId: "9", quantity: "6000", totalCost: "120000.00" },
            { itemId: "12", quantity: "500", totalCost: "50000.00" },
        ], stockedIds);
        expect(lines).toEqual([
            {
                itemId: 9n,
                direction: "IN",
                movementType: "OPENING_IN",
                qty: "6000",
                totalCost: "120000.00",
            },
            {
                itemId: 12n,
                direction: "IN",
                movementType: "OPENING_IN",
                qty: "500",
                totalCost: "50000.00",
            },
        ]);
    });
    it("buildOpeningBalanceLines rejects duplicate itemIds and non-STOCKED/inactive items", () => {
        const stockedIds = new Set([9n]);
        expect(() => (0, purchasing_helpers_1.buildOpeningBalanceLines)([
            { itemId: "9", quantity: "100", totalCost: "2000.00" },
            { itemId: "9", quantity: "50", totalCost: "1000.00" },
        ], stockedIds)).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
        expect(() => (0, purchasing_helpers_1.buildOpeningBalanceLines)([{ itemId: "99", quantity: "100", totalCost: "2000.00" }], stockedIds)).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
    });
});
//# sourceMappingURL=ks007-opening-suppliers.unit.spec.js.map