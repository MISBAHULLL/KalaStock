const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  applyNormalReceipt,
  applyPositiveOutflow,
  DomainCalculationError,
} = require("../dist/index.js");

describe("KS-006 Unit 1: Positive WMA & Exact-Exhaustion Outflow (T04, T35)", () => {
  it("T04 / AC-003: 6000 ml @20 + 24000 ml @19 -> 30000 ml, V=576000, WMA=19.20", () => {
    const res = applyNormalReceipt({
      balance: {
        currentQty: "6000.000000",
        signedBookValue: "120000.000000",
        avgUnitCost: "20.0000000000",
        lastKnownCost: "20.0000000000",
      },
      receiptQty: "24000",
      receiptTotalCost: "456000",
    });

    assert.equal(res.qtyDelta, "24000.000000");
    assert.equal(res.valueDelta, "456000.000000");
    assert.equal(res.unitCostSnapshot, "19.0000000000");
    assert.deepEqual(res.nextBalance, {
      currentQty: "30000.000000",
      signedBookValue: "576000.000000",
      avgUnitCost: "19.2000000000",
      lastKnownCost: "19.0000000000",
    });
  });

  it("rejects applying normal WMA receipt when currentQty is negative (AGENTS.md non-negotiable)", () => {
    assert.throws(
      () =>
        applyNormalReceipt({
          balance: {
            currentQty: "-150.000000",
            signedBookValue: "-3000.000000",
            avgUnitCost: null,
            lastKnownCost: "20.0000000000",
          },
          receiptQty: "1000",
          receiptTotalCost: "25000",
        }),
      (err) => err instanceof DomainCalculationError && err.code === "NEGATIVE_STOCK_REQUIRES_SETTLEMENT",
    );
  });

  it("computes partial outflow at current WMA and updates remaining Q and V accurately", () => {
    const res = applyPositiveOutflow({
      balance: {
        currentQty: "30000.000000",
        signedBookValue: "576000.000000",
        avgUnitCost: "19.2000000000",
        lastKnownCost: "19.0000000000",
      },
      outflowQty: "150",
    });

    assert.equal(res.qtyDelta, "-150.000000");
    assert.equal(res.valueDelta, "-2880.000000");
    assert.equal(res.unitCostSnapshot, "19.2000000000");
    assert.deepEqual(res.nextBalance, {
      currentQty: "29850.000000",
      signedBookValue: "573120.000000",
      avgUnitCost: "19.2000000000",
      lastKnownCost: "19.0000000000",
    });
  });

  it("T35 / AC-022: sequential outflows exhausting 3 units worth Rp100 leave Q=0, V=0, WMA=null with zero rounding residual", () => {
    let balance = {
      currentQty: "3.000000",
      signedBookValue: "100.000000",
      avgUnitCost: "33.3333333333",
      lastKnownCost: "33.3333333333",
    };

    const step1 = applyPositiveOutflow({ balance, outflowQty: "1" });
    balance = step1.nextBalance;

    const step2 = applyPositiveOutflow({ balance, outflowQty: "1" });
    balance = step2.nextBalance;

    const step3 = applyPositiveOutflow({ balance, outflowQty: "1" });
    balance = step3.nextBalance;

    // Final state must have ZERO quantity, ZERO book value, NULL WMA, and retained lastKnownCost
    assert.deepEqual(balance, {
      currentQty: "0.000000",
      signedBookValue: "0.000000",
      avgUnitCost: null,
      lastKnownCost: "33.3333333333",
    });

    // Sum of all 3 value_deltas must equal -100.000000 exactly (no phantom cent lost!)
    const totalOutflowValue =
      Number(step1.valueDelta) + Number(step2.valueDelta) + Number(step3.valueDelta);
    assert.equal(totalOutflowValue.toFixed(6), "-100.000000");
  });

  it("rejects outflow exceeding available stock (INSUFFICIENT_STOCK) and handles zero-cost stock without -0", () => {
    assert.throws(
      () =>
        applyPositiveOutflow({
          balance: {
            currentQty: "10.000000",
            signedBookValue: "200.000000",
            avgUnitCost: "20.0000000000",
            lastKnownCost: "20.0000000000",
          },
          outflowQty: "10.000001",
        }),
      (err) => err instanceof DomainCalculationError && err.code === "INSUFFICIENT_STOCK",
    );

    // Legitimate zero-cost stock must never emit "-0.000000"
    const zeroCostOut = applyPositiveOutflow({
      balance: {
        currentQty: "5.000000",
        signedBookValue: "0.000000",
        avgUnitCost: "0.0000000000",
        lastKnownCost: "0.0000000000",
      },
      outflowQty: "5",
    });
    assert.equal(zeroCostOut.valueDelta, "0.000000");
    assert.equal(zeroCostOut.nextBalance.currentQty, "0.000000");
    assert.equal(zeroCostOut.nextBalance.avgUnitCost, null);
  });
});
