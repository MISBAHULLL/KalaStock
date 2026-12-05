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


describe("KS-008 Unit 2: Oldest-First Deficit Settlement Engine (T12-T16, T43-T44)", () => {
  const { settleReceiptAgainstDeficits } = require("../dist/index.js");

  it("T12 & T13: partial settlement (100 @25) then exact-zero settlement (50 @25) on Q=-150 @20", () => {
    const step1 = settleReceiptAgainstDeficits({
      balance: {
        currentQty: "-150.000000",
        signedBookValue: "-3000.000000",
        avgUnitCost: null,
        lastKnownCost: "20.0000000000",
      },
      receiptQty: "100",
      receiptTotalCost: "2500",
      openDeficits: [
        {
          id: "def-1",
          sequence: 1n,
          remainingQty: "150.000000",
          provisionalUnitCost: "20.0000000000",
          remainingProvisionalValue: "3000.000000",
        },
      ],
    });

    assert.equal(step1.totalCogsAdjustment, "500.000000");
    assert.equal(step1.totalInventoryValueAdjustment, "-500.000000");
    assert.equal(step1.allocations[0].nextStatus, "PARTIAL");
    assert.equal(step1.allocations[0].nextRemainingQty, "50.000000");
    assert.deepEqual(step1.nextBalance, {
      currentQty: "-50.000000",
      signedBookValue: "-1000.000000",
      avgUnitCost: null,
      lastKnownCost: "25.0000000000",
    });

    // T13: Next receipt 50 @ 25 brings Q=0, V=0, WMA=null, adjustment=+250
    const step2 = settleReceiptAgainstDeficits({
      balance: step1.nextBalance,
      receiptQty: "50",
      receiptTotalCost: "1250",
      openDeficits: [
        {
          id: "def-1",
          sequence: 1n,
          remainingQty: step1.allocations[0].nextRemainingQty,
          provisionalUnitCost: "20.0000000000",
          remainingProvisionalValue: step1.allocations[0].nextRemainingProvisionalValue,
        },
      ],
    });

    assert.equal(step2.totalCogsAdjustment, "250.000000");
    assert.equal(step2.allocations[0].nextStatus, "SETTLED");
    assert.deepEqual(step2.nextBalance, {
      currentQty: "0.000000",
      signedBookValue: "0.000000",
      avgUnitCost: null,
      lastKnownCost: "25.0000000000",
    });
  });

  it("T14 / AC-008: excess receipt 1000 @25 on Q=-150 @20 -> Q=850, V=21250, WMA=25, adjustment=+750", () => {
    const res = settleReceiptAgainstDeficits({
      balance: {
        currentQty: "-150.000000",
        signedBookValue: "-3000.000000",
        avgUnitCost: null,
        lastKnownCost: "20.0000000000",
      },
      receiptQty: "1000",
      receiptTotalCost: "25000",
      openDeficits: [
        {
          id: "def-1",
          sequence: 1n,
          remainingQty: "150.000000",
          provisionalUnitCost: "20.0000000000",
          remainingProvisionalValue: "3000.000000",
        },
      ],
    });

    assert.equal(res.totalCogsAdjustment, "750.000000");
    assert.equal(res.totalInventoryValueAdjustment, "-750.000000");
    assert.deepEqual(res.nextBalance, {
      currentQty: "850.000000",
      signedBookValue: "21250.000000",
      avgUnitCost: "25.0000000000",
      lastKnownCost: "25.0000000000",
    });
  });

  it("T15: unknown cost sale 100 settled by 60 @25 then 40 @30 -> total final COGS=2700, Q=0, V=0", () => {
    const part1 = settleReceiptAgainstDeficits({
      balance: {
        currentQty: "-100.000000",
        signedBookValue: "0.000000",
        avgUnitCost: null,
        lastKnownCost: null,
      },
      receiptQty: "60",
      receiptTotalCost: "1500",
      openDeficits: [
        {
          id: "def-uncosted",
          sequence: 1n,
          remainingQty: "100.000000",
          provisionalUnitCost: null,
          remainingProvisionalValue: "0.000000",
        },
      ],
    });

    assert.equal(part1.totalCogsAdjustment, "1500.000000");
    assert.equal(part1.nextBalance.currentQty, "-40.000000");
    assert.equal(part1.nextBalance.signedBookValue, "0.000000");

    const part2 = settleReceiptAgainstDeficits({
      balance: part1.nextBalance,
      receiptQty: "40",
      receiptTotalCost: "1200",
      openDeficits: [
        {
          id: "def-uncosted",
          sequence: 1n,
          remainingQty: part1.allocations[0].nextRemainingQty,
          provisionalUnitCost: null,
          remainingProvisionalValue: "0.000000",
        },
      ],
    });

    assert.equal(part2.totalCogsAdjustment, "1200.000000");
    assert.equal(part2.nextBalance.currentQty, "0.000000");
    assert.equal(part2.nextBalance.signedBookValue, "0.000000");
    assert.equal(part2.nextBalance.avgUnitCost, null);
    assert.equal(Number(part1.totalCogsAdjustment) + Number(part2.totalCogsAdjustment), 2700);
  });

  it("T16: multiple deficits settle oldest-first with deterministic residual allocation (3 units @ Rp100)", () => {
    // Passed intentionally out of order (seq 3, 1, 2) to verify oldest-first sorting
    const res = settleReceiptAgainstDeficits({
      balance: {
        currentQty: "-3.000000",
        signedBookValue: "-60.000000",
        avgUnitCost: null,
        lastKnownCost: "20.0000000000",
      },
      receiptQty: "3",
      receiptTotalCost: "100",
      openDeficits: [
        { id: "d3", sequence: 3n, remainingQty: "1.000000", provisionalUnitCost: "20.0000000000", remainingProvisionalValue: "20.000000" },
        { id: "d1", sequence: 1n, remainingQty: "1.000000", provisionalUnitCost: "20.0000000000", remainingProvisionalValue: "20.000000" },
        { id: "d2", sequence: 2n, remainingQty: "1.000000", provisionalUnitCost: "20.0000000000", remainingProvisionalValue: "20.000000" },
      ],
    });

    assert.deepEqual(
      res.allocations.map((a) => a.deficitId),
      ["d1", "d2", "d3"],
    );
    assert.equal(res.allocations[0].receiptValueAllocated, "33.333333");
    assert.equal(res.allocations[1].receiptValueAllocated, "33.333333");
    // Last eligible allocation absorbs rounding residual exactly (33.333334)
    assert.equal(res.allocations[2].receiptValueAllocated, "33.333334");
    assert.equal(res.totalCogsAdjustment, "40.000000");
    assert.equal(res.nextBalance.currentQty, "0.000000");
    assert.equal(res.nextBalance.signedBookValue, "0.000000");
  });

  it("T43: receipt price lower than provisional reference yields NEGATIVE COGS adjustment", () => {
    const res = settleReceiptAgainstDeficits({
      balance: {
        currentQty: "-150.000000",
        signedBookValue: "-3000.000000",
        avgUnitCost: null,
        lastKnownCost: "20.0000000000",
      },
      receiptQty: "150",
      receiptTotalCost: "2700", // Rp18/ml < Rp20/ml provisional
      openDeficits: [
        {
          id: "def-1",
          sequence: 1n,
          remainingQty: "150.000000",
          provisionalUnitCost: "20.0000000000",
          remainingProvisionalValue: "3000.000000",
        },
      ],
    });

    assert.equal(res.totalCogsAdjustment, "-300.000000");
    assert.equal(res.totalInventoryValueAdjustment, "300.000000");
    assert.equal(res.nextBalance.currentQty, "0.000000");
    assert.equal(res.nextBalance.signedBookValue, "0.000000");
  });

  it("T44: rejects duplicate deficit IDs to prevent double allocation", () => {
    assert.throws(
      () =>
        settleReceiptAgainstDeficits({
          balance: {
            currentQty: "-100.000000",
            signedBookValue: "-2000.000000",
            avgUnitCost: null,
            lastKnownCost: "20.0000000000",
          },
          receiptQty: "100",
          receiptTotalCost: "2500",
          openDeficits: [
            { id: "dup", sequence: 1n, remainingQty: "50.000000", provisionalUnitCost: "20.0000000000", remainingProvisionalValue: "1000.000000" },
            { id: "dup", sequence: 2n, remainingQty: "50.000000", provisionalUnitCost: "20.0000000000", remainingProvisionalValue: "1000.000000" },
          ],
        }),
      (err) => err instanceof DomainCalculationError && err.code === "DUPLICATE_DEFICIT_ALLOCATION",
    );
  });
});
