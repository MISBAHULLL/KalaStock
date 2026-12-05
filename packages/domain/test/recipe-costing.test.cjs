"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  calculateRecipeCurrentCost,
  calculateRecipeMarginMetrics,
  resolveComponentUnitCost,
} = require("../dist/index.js");

describe("KS-010 Unit 1: Pure Read-Only Recipe Costing & Margin Engine (FR-COST-002..006, T32)", () => {
  it("prioritizes active positive ACTUAL_WMA over lastKnownCost and costReference", () => {
    const basis = new Map([
      [
        "beans",
        {
          currentQty: "500.000000",
          avgUnitCost: "200.0000000000",
          lastKnownCost: "180.0000000000",
          costReferenceUnitCost: "150.0000000000",
        },
      ],
      [
        "milk",
        {
          currentQty: "1000.000000",
          avgUnitCost: "20.0000000000",
          lastKnownCost: "19.0000000000",
          costReferenceUnitCost: null,
        },
      ],
    ]);

    const result = calculateRecipeCurrentCost({
      yieldQty: "1",
      leaves: [
        { itemId: "beans", qty: "18.000000" }, // 18 * 200 = 3600
        { itemId: "milk", qty: "150.000000" }, // 150 * 20 = 3000
      ],
      costBasisByItemId: basis,
      sellingPrice: "22000",
    });

    assert.equal(result.costCompleteness, "COMPLETE_ACTUAL");
    assert.equal(result.totalBatchCost, "6600.000000");
    assert.equal(result.unitCost, "6600.0000000000");
    assert.equal(result.unitCostDisplay, "6600.00");
    assert.equal(result.margin.marginStatus, "ACTUAL");
    assert.equal(result.margin.sellingPrice, "22000.00");
    assert.equal(result.margin.ingredientMargin, "15400.00");
    assert.equal(result.margin.foodCostPct, "30.00");
    assert.equal(result.margin.ingredientMarginPct, "70.00");
    assert.deepEqual(result.missingItemIds, []);
  });

  it("marks recipe ESTIMATED when stock is zero and falls back to LAST_KNOWN_COST or COST_REFERENCE", () => {
    const basis = new Map([
      [
        "beans",
        {
          currentQty: "0.000000",
          avgUnitCost: null,
          lastKnownCost: "250.0000000000",
          costReferenceUnitCost: "190.0000000000",
        },
      ],
      [
        "syrup",
        {
          currentQty: "0.000000",
          avgUnitCost: null,
          lastKnownCost: null,
          costReferenceUnitCost: "50.0000000000",
        },
      ],
    ]);

    const result = calculateRecipeCurrentCost({
      yieldQty: "1",
      leaves: [
        { itemId: "beans", qty: "20.000000" }, // 5000 (LAST_KNOWN_COST)
        { itemId: "syrup", qty: "20.000000" }, // 1000 (COST_REFERENCE)
      ],
      costBasisByItemId: basis,
      sellingPrice: "24000",
    });

    assert.equal(result.costCompleteness, "ESTIMATED");
    assert.equal(result.components[0].source, "LAST_KNOWN_COST");
    assert.equal(result.components[1].source, "COST_REFERENCE");
    assert.equal(result.unitCostDisplay, "6000.00");
    assert.equal(result.margin.marginStatus, "ESTIMATED");
    assert.equal(result.margin.ingredientMargin, "18000.00");
    assert.equal(result.margin.foodCostPct, "25.00");
    assert.equal(result.margin.ingredientMarginPct, "75.00");
  });

  it("T32: revenue = 0 or null sellingPrice yields NOT_APPLICABLE (N/A) without division by zero", () => {
    const zeroRev = calculateRecipeMarginMetrics("6600.0000000000", "0", "COMPLETE_ACTUAL");
    assert.equal(zeroRev.marginStatus, "NOT_APPLICABLE");
    assert.equal(zeroRev.sellingPrice, "0.00");
    assert.equal(zeroRev.ingredientMargin, null);
    assert.equal(zeroRev.foodCostPct, null);
    assert.equal(zeroRev.ingredientMarginPct, null);

    const nullRev = calculateRecipeMarginMetrics("6600.0000000000", null, "COMPLETE_ACTUAL");
    assert.equal(nullRev.marginStatus, "NOT_APPLICABLE");
    assert.equal(nullRev.sellingPrice, null);
    assert.equal(nullRev.ingredientMargin, null);
  });

  it("T32: missing component cost yields INCOMPLETE and marginStatus UNCOSTED (never final)", () => {
    const basis = new Map([
      [
        "beans",
        {
          currentQty: "500.000000",
          avgUnitCost: "200.0000000000",
          lastKnownCost: null,
          costReferenceUnitCost: null,
        },
      ],
    ]);

    const result = calculateRecipeCurrentCost({
      yieldQty: "1",
      leaves: [
        { itemId: "beans", qty: "18.000000" },
        { itemId: "mystery_powder", qty: "10.000000" },
      ],
      costBasisByItemId: basis,
      sellingPrice: "25000",
    });

    assert.equal(result.costCompleteness, "INCOMPLETE");
    assert.equal(result.totalBatchCost, null);
    assert.equal(result.unitCost, null);
    assert.deepEqual(result.missingItemIds, ["mystery_powder"]);
    assert.equal(result.margin.marginStatus, "UNCOSTED");
    assert.equal(result.margin.sellingPrice, "25000.00");
    assert.equal(result.margin.ingredientMargin, null);
    assert.equal(result.margin.foodCostPct, null);
    assert.equal(result.margin.ingredientMarginPct, null);
  });

  it("T32: valid zero cost (legitimate 0 WMA) is distinct from UNCOSTED and computes 0.00% food cost / 100.00% margin", () => {
    const resolved = resolveComponentUnitCost({
      currentQty: "1000.000000",
      avgUnitCost: "0.0000000000",
      lastKnownCost: null,
      costReferenceUnitCost: null,
    });
    assert.equal(resolved.source, "ACTUAL_WMA");
    assert.equal(resolved.unitCost, "0.0000000000");

    const basis = new Map([
      [
        "filtered_water",
        {
          currentQty: "10000.000000",
          avgUnitCost: "0.0000000000",
          lastKnownCost: null,
          costReferenceUnitCost: null,
        },
      ],
    ]);

    const result = calculateRecipeCurrentCost({
      yieldQty: "1",
      leaves: [{ itemId: "filtered_water", qty: "250.000000" }],
      costBasisByItemId: basis,
      sellingPrice: "10000",
    });

    assert.equal(result.costCompleteness, "COMPLETE_ACTUAL");
    assert.equal(result.totalBatchCost, "0.000000");
    assert.equal(result.unitCost, "0.0000000000");
    assert.equal(result.margin.marginStatus, "ACTUAL");
    assert.equal(result.margin.ingredientMargin, "10000.00");
    assert.equal(result.margin.foodCostPct, "0.00");
    assert.equal(result.margin.ingredientMarginPct, "100.00");
  });

  it("rejects negative sellingPrice", () => {
    assert.throws(
      () => calculateRecipeMarginMetrics("5000", "-100", "COMPLETE_ACTUAL"),
      /INVALID_SELLING_PRICE|negatif/i,
    );
  });
});
