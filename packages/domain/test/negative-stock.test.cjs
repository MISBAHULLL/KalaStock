const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { applySaleConsumption, DomainCalculationError } = require("../dist/index.js");

describe("KS-008 Unit 1: Negative Stock Sale Consumption Splitter (T11, T15)", () => {
  it("handles fully covered sale as FINAL without creating a deficit", () => {
    const res = applySaleConsumption({
      balance: {
        currentQty: "500.000000",
        signedBookValue: "10000.000000",
        avgUnitCost: "20.0000000000",
        lastKnownCost: "20.0000000000",
      },
      requiredQty: "200",
    });

    assert.equal(res.costStatus, "FINAL");
    assert.equal(res.coveredQty, "200.000000");
    assert.equal(res.deficitQty, "0.000000");
    assert.equal(res.knownCogs, "4000.000000");
    assert.equal(res.originalCogs, "4000.000000");
    assert.equal(res.deficitRecord, null);
    assert.equal(res.nextBalance.currentQty, "300.000000");
    assert.equal(res.nextBalance.signedBookValue, "6000.000000");
    assert.equal(res.nextBalance.avgUnitCost, "20.0000000000");
  });

  it("T11 / AC-007: 500 ml @20, sale 650 ml -> Q=-150, V=-3000, COGS=13000, PROVISIONAL, deficit 150", () => {
    const res = applySaleConsumption({
      balance: {
        currentQty: "500.000000",
        signedBookValue: "10000.000000",
        avgUnitCost: "20.0000000000",
        lastKnownCost: "20.0000000000",
      },
      requiredQty: "650",
    });

    assert.equal(res.qtyDelta, "-650.000000");
    assert.equal(res.valueDelta, "-13000.000000");
    assert.equal(res.coveredQty, "500.000000");
    assert.equal(res.deficitQty, "150.000000");
    assert.equal(res.knownCogs, "13000.000000");
    assert.equal(res.originalCogs, "13000.000000");
    assert.equal(res.costStatus, "PROVISIONAL");
    assert.deepEqual(res.deficitRecord, {
      originalQty: "150.000000",
      remainingQty: "150.000000",
      provisionalUnitCost: "20.0000000000",
      remainingProvisionalValue: "3000.000000",
    });
    assert.deepEqual(res.nextBalance, {
      currentQty: "-150.000000",
      signedBookValue: "-3000.000000",
      avgUnitCost: null,
      lastKnownCost: "20.0000000000",
    });
  });

  it("handles additional sale on already-negative stock (coveredQty = 0)", () => {
    const res = applySaleConsumption({
      balance: {
        currentQty: "-150.000000",
        signedBookValue: "-3000.000000",
        avgUnitCost: null,
        lastKnownCost: "20.0000000000",
      },
      requiredQty: "50",
    });

    assert.equal(res.coveredQty, "0.000000");
    assert.equal(res.deficitQty, "50.000000");
    assert.equal(res.knownCogs, "1000.000000");
    assert.equal(res.costStatus, "PROVISIONAL");
    assert.equal(res.nextBalance.currentQty, "-200.000000");
    assert.equal(res.nextBalance.signedBookValue, "-4000.000000");
    assert.equal(res.nextBalance.avgUnitCost, null);
  });

  it("T15 / AC-016: unknown cost sale 100 ml -> Q=-100, V=0 placeholder, UNCOSTED, originalCogs=null", () => {
    const res = applySaleConsumption({
      balance: {
        currentQty: "0.000000",
        signedBookValue: "0.000000",
        avgUnitCost: null,
        lastKnownCost: null,
      },
      requiredQty: "100",
    });

    assert.equal(res.qtyDelta, "-100.000000");
    assert.equal(res.valueDelta, "0.000000");
    assert.equal(res.coveredQty, "0.000000");
    assert.equal(res.deficitQty, "100.000000");
    assert.equal(res.knownCogs, "0.000000");
    assert.equal(res.originalCogs, null);
    assert.equal(res.costStatus, "UNCOSTED");
    assert.deepEqual(res.deficitRecord, {
      originalQty: "100.000000",
      remainingQty: "100.000000",
      provisionalUnitCost: null,
      remainingProvisionalValue: "0.000000",
    });
    assert.deepEqual(res.nextBalance, {
      currentQty: "-100.000000",
      signedBookValue: "0.000000",
      avgUnitCost: null,
      lastKnownCost: null,
    });
  });

  it("rejects non-positive requiredQty", () => {
    assert.throws(
      () =>
        applySaleConsumption({
          balance: {
            currentQty: "100.000000",
            signedBookValue: "2000.000000",
            avgUnitCost: "20.0000000000",
            lastKnownCost: "20.0000000000",
          },
          requiredQty: "0",
        }),
      (err) => err instanceof DomainCalculationError && err.code === "INVALID_QUANTITY",
    );
  });
});
