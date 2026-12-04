const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { convertPurchaseToBaseUnit, DomainCalculationError } = require("../dist/index.js");

describe("KS-005 Unit 1: Pure Decimal Unit Conversion (T03 / AC-002)", () => {
  it("T03 / AC-002: converts 2 cartons x 12000 ml at Rp456000 to 24000 ml @ Rp19/ml", () => {
    const result = convertPurchaseToBaseUnit({
      purchaseQty: "2",
      toBaseMultiplier: "12000",
      totalCost: "456000.00",
      baseUnit: "ml",
    });

    assert.deepEqual(result, {
      conversionSnapshot: "12000.000000",
      baseQtyAdded: "24000.000000",
      unitCost: "19.0000000000",
    });
  });

  it("handles repeating decimals with 10-decimal HALF_UP precision without JS float drift", () => {
    const result = convertPurchaseToBaseUnit({
      purchaseQty: "1",
      toBaseMultiplier: "900",
      totalCost: "24600.00",
      baseUnit: "ml",
    });

    assert.equal(result.baseQtyAdded, "900.000000");
    assert.equal(result.unitCost, "27.3333333333");
  });

  it("allows legitimate zero-cost receipt (totalCost = 0)", () => {
    const result = convertPurchaseToBaseUnit({
      purchaseQty: "5",
      toBaseMultiplier: "1",
      totalCost: "0.00",
      baseUnit: "pcs",
    });

    assert.equal(result.baseQtyAdded, "5.000000");
    assert.equal(result.unitCost, "0.0000000000");
  });

  it("rejects fractional pcs, non-positive qty/multiplier, negative cost, and positive qty rounding to zero", () => {
    assert.throws(
      () =>
        convertPurchaseToBaseUnit({
          purchaseQty: "1.5",
          toBaseMultiplier: "1",
          totalCost: "10000.00",
          baseUnit: "pcs",
        }),
      DomainCalculationError,
    );

    assert.throws(
      () =>
        convertPurchaseToBaseUnit({
          purchaseQty: "0",
          toBaseMultiplier: "1000",
          totalCost: "10000.00",
          baseUnit: "gram",
        }),
      DomainCalculationError,
    );

    assert.throws(
      () =>
        convertPurchaseToBaseUnit({
          purchaseQty: "1",
          toBaseMultiplier: "-500",
          totalCost: "10000.00",
          baseUnit: "gram",
        }),
      DomainCalculationError,
    );

    assert.throws(
      () =>
        convertPurchaseToBaseUnit({
          purchaseQty: "1",
          toBaseMultiplier: "1000",
          totalCost: "-1.00",
          baseUnit: "gram",
        }),
      DomainCalculationError,
    );

    // Positive quantity that rounds to 0 at 6 decimal places must be rejected (SDD §7)
    assert.throws(
      () =>
        convertPurchaseToBaseUnit({
          purchaseQty: "0.0000001",
          toBaseMultiplier: "1",
          totalCost: "100.00",
          baseUnit: "gram",
        }),
      DomainCalculationError,
    );
  });
});
