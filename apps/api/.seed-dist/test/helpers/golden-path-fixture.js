"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GOLDEN_PATH_EXPECTED_BALANCES = void 0;
exports.findGoldenPathBalanceDiscrepancies = findGoldenPathBalanceDiscrepancies;
/**
 * Independent expected-value fixture for the KS-017 Golden Path scenario
 * (derived strictly by hand from docs/TEST_PLAN.md arithmetic — independent of runtime code):
 *
 * - GP-BEANS:
 *   Opening 500g @200 (100,000) + Purchase 1 pack=500g @240 (120,000) => 1,000g @220 (220,000)
 *   - Manual Sale 2 lattes (-40g) - CSV Sale 1 latte (-20g) => 940g
 *   - Waste (-10g) - Erroneous Waste (-20g) + Safe Reversal (+20g) => 930g
 *   - Opname physical 925g (-5g) => 925g @220 = Rp203,500.00
 *
 * - GP-MILK:
 *   Opening 500ml @20 (10,000) - Manual Sale (-400ml) => 100ml @20 (2,000)
 *   - CSV Sale (-200ml) => -100ml provisional @20 (-2,000)
 *   + Delayed Purchase 1,000ml @25 (25,000) + Settlement VALUE_ADJUSTMENT (-500)
 *   => 900ml @25 = Rp22,500.00
 *
 * - GP-SUGAR:
 *   Opening 1,000g @20 (20,000) - Syrup Production (-500g) => 500g @20 = Rp10,000.00
 *
 * - GP-SYRUP (STOCKED semi-finished boundary):
 *   Production +1,000ml from Rp10,000 Sugar => 1,000ml @10 (10,000)
 *   - Manual Sale (-50ml) - CSV Sale (-25ml) => 925ml @10 = Rp9,250.00
 */
exports.GOLDEN_PATH_EXPECTED_BALANCES = [
    {
        sku: "GP-BEANS",
        expectedQty: "925.000000",
        expectedSignedBookValue: "203500.000000",
        expectedAvgUnitCost: "220.0000000000",
    },
    {
        sku: "GP-MILK",
        expectedQty: "900.000000",
        expectedSignedBookValue: "22500.000000",
        expectedAvgUnitCost: "25.0000000000",
    },
    {
        sku: "GP-SUGAR",
        expectedQty: "500.000000",
        expectedSignedBookValue: "10000.000000",
        expectedAvgUnitCost: "20.0000000000",
    },
    {
        sku: "GP-SYRUP",
        expectedQty: "925.000000",
        expectedSignedBookValue: "9250.000000",
        expectedAvgUnitCost: "10.0000000000",
    },
];
function findGoldenPathBalanceDiscrepancies(actualRows, expected = exports.GOLDEN_PATH_EXPECTED_BALANCES) {
    const actualBySku = new Map();
    for (const row of actualRows) {
        if (typeof row.sku === "string" && row.sku.length > 0) {
            actualBySku.set(row.sku, row);
        }
    }
    const discrepancies = [];
    for (const exp of expected) {
        const actual = actualBySku.get(exp.sku);
        if (!actual) {
            discrepancies.push({
                sku: exp.sku,
                field: "MISSING_ITEM",
                expected: exp.expectedQty,
                actual: null,
            });
            continue;
        }
        const actualQty = actual.currentQty ?? null;
        if (actualQty !== exp.expectedQty) {
            discrepancies.push({
                sku: exp.sku,
                field: "currentQty",
                expected: exp.expectedQty,
                actual: actualQty,
            });
        }
        const actualBookValue = actual.signedBookValue ?? null;
        if (actualBookValue !== exp.expectedSignedBookValue) {
            discrepancies.push({
                sku: exp.sku,
                field: "signedBookValue",
                expected: exp.expectedSignedBookValue,
                actual: actualBookValue,
            });
        }
        const actualAvgCost = actual.avgUnitCost ?? null;
        if (actualAvgCost !== exp.expectedAvgUnitCost) {
            discrepancies.push({
                sku: exp.sku,
                field: "avgUnitCost",
                expected: exp.expectedAvgUnitCost,
                actual: actualAvgCost,
            });
        }
    }
    return discrepancies;
}
//# sourceMappingURL=golden-path-fixture.js.map