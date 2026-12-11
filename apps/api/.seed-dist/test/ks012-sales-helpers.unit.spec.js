"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const sales_helpers_1 = require("../src/modules/sales/sales.helpers");
describe("KS-012 Unit 1: Sales Receipt Rollup, Costing Priority & Canonical Fingerprint (T11, T15, T18, T45)", () => {
    it("computes revenue, discount, netRevenue, and FINAL COGS for fully covered sales", () => {
        const rollup = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)([
            { itemId: "10", isNonStock: false, qtySold: "2", unitPrice: "25000.00", discount: "5000.00" },
            { itemId: "11", isNonStock: false, qtySold: "1", unitPrice: "15000.00", discount: "0.00" },
        ], [
            { knownCost: "8200.000000", originalCost: "8200.000000", costStatus: "FINAL" },
            { knownCost: "3500.000000", originalCost: "3500.000000", costStatus: "FINAL" },
        ]);
        expect(rollup).toEqual({
            grossRevenue: "65000.00",
            discount: "5000.00",
            netRevenue: "60000.00",
            knownCogs: "11700.000000",
            originalCogs: "11700.000000",
            costingStatus: "FINAL",
        });
    });
    it("T11: elevates order costingStatus to PROVISIONAL while preserving provisional originalCogs", () => {
        const rollup = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)([{ itemId: "10", isNonStock: false, qtySold: "1", unitPrice: "25000.00", discount: "0.00" }], [
            { knownCost: "3600.000000", originalCost: "3600.000000", costStatus: "FINAL" },
            { knownCost: "10000.000000", originalCost: "13000.000000", costStatus: "PROVISIONAL" },
        ]);
        expect(rollup.costingStatus).toBe("PROVISIONAL");
        expect(rollup.knownCogs).toBe("13600.000000");
        expect(rollup.originalCogs).toBe("16600.000000");
    });
    it("T15: UNCOSTED overrides PROVISIONAL/FINAL and sets originalCogs = null while tracking knownCogs", () => {
        const rollup = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)([{ itemId: "10", isNonStock: false, qtySold: "1", unitPrice: "30000.00", discount: "0.00" }], [
            { knownCost: "3600.000000", originalCost: "3600.000000", costStatus: "FINAL" },
            { knownCost: "10000.000000", originalCost: "13000.000000", costStatus: "PROVISIONAL" },
            { knownCost: "0.000000", originalCost: null, costStatus: "UNCOSTED" },
        ]);
        expect(rollup.costingStatus).toBe("UNCOSTED");
        expect(rollup.knownCogs).toBe("13600.000000");
        expect(rollup.originalCogs).toBeNull();
    });
    it("T45: non-stock-only receipt produces FINAL costing with 0.000000 COGS and exact revenue", () => {
        const rollup = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)([{ isNonStock: true, qtySold: "1", unitPrice: "12000.00", discount: "2000.00" }], []);
        expect(rollup).toEqual({
            grossRevenue: "12000.00",
            discount: "2000.00",
            netRevenue: "10000.00",
            knownCogs: "0.000000",
            originalCogs: "0.000000",
            costingStatus: "FINAL",
        });
    });
    it("rejects line discount exceeding line gross amount", () => {
        expect(() => (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)([{ itemId: "10", isNonStock: false, qtySold: "1", unitPrice: "10000.00", discount: "12000.00" }], [])).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
    });
    it("T18: canonicalizes receipt key and produces order-independent fingerprint while retaining duplicate legitimate lines", () => {
        expect((0, sales_helpers_1.buildCanonicalReceiptKey)("  pos-001  ")).toBe("POS-001");
        const lineA = { itemId: "10", isNonStock: false, qtySold: "1", unitPrice: "20000.00", discount: "0.00" };
        const lineB = { itemId: "11", isNonStock: false, qtySold: "2", unitPrice: "15000.00", discount: "1000.00" };
        const soldAt = new Date("2026-12-06T10:00:00+07:00");
        const fp1 = (0, sales_helpers_1.computeReceiptFingerprint)({
            outletId: 1n,
            sourceSystem: "MANUAL",
            canonicalReceiptKey: "POS-001",
            soldAt,
            items: [lineA, lineA, lineB],
        });
        const fp2 = (0, sales_helpers_1.computeReceiptFingerprint)({
            outletId: 1n,
            sourceSystem: "MANUAL",
            canonicalReceiptKey: "POS-001",
            soldAt,
            items: [lineB, lineA, lineA],
        });
        const fpSingleA = (0, sales_helpers_1.computeReceiptFingerprint)({
            outletId: 1n,
            sourceSystem: "MANUAL",
            canonicalReceiptKey: "POS-001",
            soldAt,
            items: [lineA, lineB],
        });
        expect(fp1).toBe(fp2);
        expect(fp1).not.toBe(fpSingleA);
    });
});
//# sourceMappingURL=ks012-sales-helpers.unit.spec.js.map