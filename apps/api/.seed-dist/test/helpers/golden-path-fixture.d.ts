export interface GoldenPathExpectedItemBalance {
    readonly sku: string;
    readonly expectedQty: string;
    readonly expectedSignedBookValue: string;
    readonly expectedAvgUnitCost: string | null;
}
export interface GoldenPathActualBalanceRow {
    readonly sku?: string;
    readonly currentQty?: string;
    readonly signedBookValue?: string;
    readonly avgUnitCost?: string | null;
}
export interface GoldenPathDiscrepancy {
    readonly sku: string;
    readonly field: "MISSING_ITEM" | "currentQty" | "signedBookValue" | "avgUnitCost";
    readonly expected: string | null;
    readonly actual: string | null;
}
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
export declare const GOLDEN_PATH_EXPECTED_BALANCES: readonly GoldenPathExpectedItemBalance[];
export declare function findGoldenPathBalanceDiscrepancies(actualRows: readonly GoldenPathActualBalanceRow[], expected?: readonly GoldenPathExpectedItemBalance[]): readonly GoldenPathDiscrepancy[];
//# sourceMappingURL=golden-path-fixture.d.ts.map