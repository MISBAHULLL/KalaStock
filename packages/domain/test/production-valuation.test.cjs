"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  applyProductionOutputReceipt,
  computeProductionBatchValuation,
} = require("../dist/index.js");

describe("KS-011 Unit 1: Pure Production Yield Valuation & Output Receipt Engine (T09, T10)", () => {
  it("T09: 24600 / 900 -> 27.3333333333 output unit cost with exact Rp24600.000000 book value residual preserved", () => {
    const res = applyProductionOutputReceipt({
      outputBalance: {
        currentQty: "0.000000",
        signedBookValue: "0.000000",
        avgUnitCost: null,
        lastKnownCost: null,
      },
      totalInputCost: "24600.000000",
      expectedYieldQty: "1000.000000",
      actualYieldQty: "900.000000",
    });

    assert.equal(res.valuation.outcome, "PRODUCED");
    assert.equal(res.valuation.totalInputCost, "24600.000000");
    assert.equal(res.valuation.yieldVarianceQty, "-100.000000");
    assert.equal(res.valuation.outputUnitCost, "27.3333333333");
    assert.equal(res.valuation.productionLoss, "0.000000");

    assert.ok(res.outputMovement !== null);
    assert.equal(res.outputMovement.qtyDelta, "900.000000");
    assert.equal(res.outputMovement.valueDelta, "24600.000000");
    assert.equal(res.outputMovement.unitCostSnapshot, "27.3333333333");
    assert.equal(res.nextOutputBalance.currentQty, "900.000000");
    // Exact residual Rp24,600.000000 preserved (NOT 900 * 27.3333333333 = 24599.9999997!)
    assert.equal(res.nextOutputBalance.signedBookValue, "24600.000000");
    assert.equal(res.nextOutputBalance.avgUnitCost, "27.3333333333");
  });

  it("T10: failed production (actualYieldQty = 0) records full productionLoss and creates NO output receipt", () => {
    const initialBalance = {
      currentQty: "100.000000",
      signedBookValue: "2500.000000",
      avgUnitCost: "25.0000000000",
      lastKnownCost: "25.0000000000",
    };

    const res = applyProductionOutputReceipt({
      outputBalance: initialBalance,
      totalInputCost: "24600.000000",
      expectedYieldQty: "1000.000000",
      actualYieldQty: "0",
    });

    assert.equal(res.valuation.outcome, "FAILED_LOSS");
    assert.equal(res.valuation.actualYieldQty, "0.000000");
    assert.equal(res.valuation.yieldVarianceQty, "-1000.000000");
    assert.equal(res.valuation.outputUnitCost, null);
    assert.equal(res.valuation.productionLoss, "24600.000000");
    assert.equal(res.outputMovement, null);
    assert.deepEqual(res.nextOutputBalance, initialBalance);
  });

  it("blends produced output into existing positive WMA balance and tracks positive yield variance", () => {
    const res = applyProductionOutputReceipt({
      outputBalance: {
        currentQty: "100.000000",
        signedBookValue: "3000.000000",
        avgUnitCost: "30.0000000000",
        lastKnownCost: "30.0000000000",
      },
      totalInputCost: "22000.000000",
      expectedYieldQty: "1000.000000",
      actualYieldQty: "1100.000000",
    });

    assert.equal(res.valuation.outcome, "PRODUCED");
    assert.equal(res.valuation.yieldVarianceQty, "100.000000");
    assert.equal(res.valuation.outputUnitCost, "20.0000000000");
    // Merged balance: 100 + 1100 = 1200, V = 3000 + 22000 = 25000, WMA = 25000 / 1200 = 20.8333333333
    assert.equal(res.nextOutputBalance.currentQty, "1200.000000");
    assert.equal(res.nextOutputBalance.signedBookValue, "25000.000000");
    assert.equal(res.nextOutputBalance.avgUnitCost, "20.8333333333");
  });

  it("handles zero-cost production cleanly without negative zero", () => {
    const val = computeProductionBatchValuation({
      totalInputCost: "0",
      expectedYieldQty: "500",
      actualYieldQty: "500",
    });
    assert.equal(val.outcome, "PRODUCED");
    assert.equal(val.yieldVarianceQty, "0.000000");
    assert.equal(val.outputUnitCost, "0.0000000000");
    assert.equal(val.productionLoss, "0.000000");
  });

  it("rejects negative actualYieldQty, non-positive expectedYieldQty, and negative totalInputCost", () => {
    assert.throws(
      () =>
        computeProductionBatchValuation({
          totalInputCost: "1000",
          expectedYieldQty: "500",
          actualYieldQty: "-1",
        }),
      /INVALID_YIELD|negatif/i,
    );
    assert.throws(
      () =>
        computeProductionBatchValuation({
          totalInputCost: "1000",
          expectedYieldQty: "0",
          actualYieldQty: "100",
        }),
      /INVALID_YIELD|lebih besar/i,
    );
    assert.throws(
      () =>
        computeProductionBatchValuation({
          totalInputCost: "-5",
          expectedYieldQty: "500",
          actualYieldQty: "500",
        }),
      /INVALID_COST|negatif/i,
    );
  });
});
