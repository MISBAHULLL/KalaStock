const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  computeGrossIngredientQty,
  validateRecipeGraph,
  resolveBomConsumption,
  BomGraphError,
  DomainCalculationError,
  quantizeDecimal,
  QUANTITY_SCALE,
} = require("../dist/index.js");

describe("KS-009 Unit 1: Nested BOM, Gross Waste & Cycle/Depth Validation (T05-T08)", () => {
  it("T05: computes 100g net at 20% waste -> 125g gross and rejects 100% waste", () => {
    const gross = computeGrossIngredientQty("100", "20");
    assert.equal(quantizeDecimal(gross, QUANTITY_SCALE), "125.000000");

    assert.throws(
      () => computeGrossIngredientQty("100", "100"),
      (err) => err instanceof DomainCalculationError && err.code === "INVALID_WASTE_PCT",
    );
    assert.throws(
      () => computeGrossIngredientQty("100", "-1"),
      (err) => err instanceof DomainCalculationError && err.code === "INVALID_WASTE_PCT",
    );
  });

  it("T06 / AC-005: rejects self-reference (A->A) and circular recipes (A->B->A) with exact cycle path", () => {
    const selfRef = new Map([
      [
        "A",
        {
          recipeId: "rA",
          outputItemId: "A",
          fulfillmentMode: "MAKE_TO_ORDER",
          yieldQty: "1",
          ingredients: [{ componentItemId: "A", netQty: "10", wastePct: "0" }],
        },
      ],
    ]);

    assert.throws(
      () => validateRecipeGraph("A", selfRef),
      (err) =>
        err instanceof BomGraphError &&
        err.code === "CIRCULAR_RECIPE" &&
        JSON.stringify(err.details.path) === JSON.stringify(["A", "A"]),
    );

    const cycleAB = new Map([
      [
        "A",
        {
          recipeId: "rA",
          outputItemId: "A",
          fulfillmentMode: "MAKE_TO_ORDER",
          yieldQty: "1",
          ingredients: [{ componentItemId: "B", netQty: "10", wastePct: "0" }],
        },
      ],
      [
        "B",
        {
          recipeId: "rB",
          outputItemId: "B",
          fulfillmentMode: "STOCKED",
          yieldQty: "1",
          ingredients: [{ componentItemId: "A", netQty: "10", wastePct: "0" }],
        },
      ],
    ]);

    assert.throws(
      () => validateRecipeGraph("A", cycleAB),
      (err) =>
        err instanceof BomGraphError &&
        err.code === "CIRCULAR_RECIPE" &&
        JSON.stringify(err.details.path) === JSON.stringify(["A", "B", "A"]),
    );
  });

  it("T07: allows root 0 + 5 nested sub-recipe levels, rejects 6th level", () => {
    // Chain L0 -> L1 -> L2 -> L3 -> L4 -> L5 -> RAW (5 sub-recipe expansions = ALLOWED)
    const validDepth5 = new Map();
    for (let i = 0; i <= 5; i += 1) {
      validDepth5.set(`L${i}`, {
        recipeId: `r${i}`,
        outputItemId: `L${i}`,
        fulfillmentMode: "MAKE_TO_ORDER",
        yieldQty: "1",
        ingredients: [{ componentItemId: i === 5 ? "RAW" : `L${i + 1}`, netQty: "1", wastePct: "0" }],
      });
    }
    assert.doesNotThrow(() => validateRecipeGraph("L0", validDepth5));

    // Add L6 -> RAW so L0 -> L1 -> L2 -> L3 -> L4 -> L5 -> L6 (6th sub-recipe = REJECTED)
    const invalidDepth6 = new Map(validDepth5);
    invalidDepth6.set("L5", {
      recipeId: "r5",
      outputItemId: "L5",
      fulfillmentMode: "MAKE_TO_ORDER",
      yieldQty: "1",
      ingredients: [{ componentItemId: "L6", netQty: "1", wastePct: "0" }],
    });
    invalidDepth6.set("L6", {
      recipeId: "r6",
      outputItemId: "L6",
      fulfillmentMode: "MAKE_TO_ORDER",
      yieldQty: "1",
      ingredients: [{ componentItemId: "RAW", netQty: "1", wastePct: "0" }],
    });

    assert.throws(
      () => validateRecipeGraph("L0", invalidDepth6),
      (err) => err instanceof BomGraphError && err.code === "RECIPE_DEPTH_EXCEEDED",
    );
  });

  it("T08 / AC-004: stocked syrup sale stops at syrup while MTO espresso expands to beans", () => {
    const itemModes = new Map([
      ["LATTE", "MAKE_TO_ORDER"],
      ["ESPRESSO", "MAKE_TO_ORDER"],
      ["SYRUP", "STOCKED"],
      ["BEANS", "STOCKED"],
      ["SUGAR", "STOCKED"],
      ["MILK", "STOCKED"],
    ]);

    const recipes = new Map([
      [
        "LATTE",
        {
          recipeId: "r-latte",
          outputItemId: "LATTE",
          fulfillmentMode: "MAKE_TO_ORDER",
          yieldQty: "1",
          ingredients: [
            { componentItemId: "SYRUP", netQty: "20", wastePct: "0" },
            { componentItemId: "ESPRESSO", netQty: "1", wastePct: "0" },
            { componentItemId: "MILK", netQty: "150", wastePct: "0" },
          ],
        },
      ],
      [
        "ESPRESSO",
        {
          recipeId: "r-espresso",
          outputItemId: "ESPRESSO",
          fulfillmentMode: "MAKE_TO_ORDER",
          yieldQty: "1",
          ingredients: [{ componentItemId: "BEANS", netQty: "18", wastePct: "0" }],
        },
      ],
      [
        "SYRUP",
        {
          recipeId: "r-syrup",
          outputItemId: "SYRUP",
          fulfillmentMode: "STOCKED",
          yieldQty: "1000",
          ingredients: [{ componentItemId: "SUGAR", netQty: "500", wastePct: "0" }],
        },
      ],
    ]);

    // Sale of 3 lattes: deducts 60 ml SYRUP (stops here, NO SUGAR!), 54g BEANS, 450 ml MILK
    const salePlan = resolveBomConsumption("LATTE", "3", itemModes, recipes);
    assert.deepEqual(salePlan.leaves, [
      { itemId: "BEANS", qty: "54.000000" },
      { itemId: "MILK", qty: "450.000000" },
      { itemId: "SYRUP", qty: "60.000000" },
    ]);

    // Production of 1000 ml STOCKED syrup explicitly expands root -> deducts 500g SUGAR
    const prodPlan = resolveBomConsumption("SYRUP", "1000", itemModes, recipes, {
      expandRootIfStocked: true,
    });
    assert.deepEqual(prodPlan.leaves, [{ itemId: "SUGAR", qty: "500.000000" }]);
  });
});
