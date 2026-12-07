const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeProfitabilityReport,
  simulateRecipeCost,
  sanitizeCsvCell,
  serializeFormulaSafeCsv,
} = require("../dist/index.js");

test("T24 & FR-REPORT-013/015: separates Original vs Adjusted COGS and respects historical cutoffAt", () => {
  const orders = [
    {
      id: "1",
      netRevenue: "56000.00",
      originalCogs: "17300.000000",
      knownCogs: "17300.000000",
      costingStatus: "FINAL",
    },
    {
      id: "2",
      netRevenue: "30000.00",
      originalCogs: "8650.000000",
      knownCogs: "8650.000000",
      costingStatus: "FINAL",
    },
  ];
  const refunds = [{ salesOrderId: "1", amount: "10000.00" }];
  const costAdjustments = [
    { id: "10", amount: "500.000000", postedAt: new Date("2026-12-07T11:00:00+07:00") },
    { id: "11", amount: "-200.000000", postedAt: new Date("2026-12-08T09:00:00+07:00") },
  ];

  // Mode ORIGINAL ignores adjustments completely -> selectedCogs = 25950.000000
  const originalView = computeProfitabilityReport({
    orders,
    refunds,
    costAdjustments,
    mode: "ORIGINAL",
  });
  assert.equal(originalView.grossNetSales, "86000.00");
  assert.equal(originalView.totalRefunds, "10000.00");
  assert.equal(originalView.effectiveNetRevenue, "76000.00");
  assert.equal(originalView.originalCogs, "25950.000000");
  assert.equal(originalView.costAdjustmentsTotal, "300.000000");
  assert.equal(originalView.adjustedCogs, "26250.000000");
  assert.equal(originalView.selectedCogs, "25950.000000");
  assert.equal(originalView.ingredientMargin, "50050.00");
  assert.equal(originalView.marginStatus, "FINAL");

  // Mode ADJUSTED with cutoffAt 2026-12-07T23:59:59+07:00 includes ONLY adj #10 (+500), excludes #11 (-200)
  const cutoffView = computeProfitabilityReport({
    orders,
    refunds,
    costAdjustments,
    mode: "ADJUSTED",
    cutoffAt: new Date("2026-12-07T23:59:59+07:00"),
  });
  assert.equal(cutoffView.costAdjustmentsTotal, "500.000000");
  assert.equal(cutoffView.adjustedCogs, "26450.000000");
  assert.equal(cutoffView.selectedCogs, "26450.000000");
  assert.equal(cutoffView.ingredientMargin, "49550.00");
});

test("T32: zero revenue yields NOT_APPLICABLE; UNCOSTED blocks final margin while showing known subtotal; valid zero cost is distinct", () => {
  // 1. Zero effective revenue (e.g. full refund) -> NOT_APPLICABLE
  const zeroRev = computeProfitabilityReport({
    orders: [
      {
        id: "1",
        netRevenue: "25000.00",
        originalCogs: "8000.000000",
        knownCogs: "8000.000000",
        costingStatus: "FINAL",
      },
    ],
    refunds: [{ salesOrderId: "1", amount: "25000.00" }],
    costAdjustments: [],
    mode: "ADJUSTED",
  });
  assert.equal(zeroRev.effectiveNetRevenue, "0.00");
  assert.equal(zeroRev.marginStatus, "NOT_APPLICABLE");
  assert.equal(zeroRev.ingredientMargin, null);
  assert.equal(zeroRev.ingredientMarginPct, null);
  assert.equal(zeroRev.foodCostPct, null);

  // 2. Mixed FINAL + UNCOSTED -> final margin MUST be null (never 100%!), knownOriginalCogs preserved
  const uncosted = computeProfitabilityReport({
    orders: [
      {
        id: "1",
        netRevenue: "30000.00",
        originalCogs: "10000.000000",
        knownCogs: "10000.000000",
        costingStatus: "FINAL",
      },
      {
        id: "2",
        netRevenue: "20000.00",
        originalCogs: null,
        knownCogs: "0.000000",
        costingStatus: "UNCOSTED",
      },
    ],
    refunds: [],
    costAdjustments: [],
    mode: "ADJUSTED",
  });
  assert.equal(uncosted.costCompleteness, "INCOMPLETE");
  assert.equal(uncosted.marginStatus, "UNCOSTED");
  assert.equal(uncosted.originalCogs, null);
  assert.equal(uncosted.adjustedCogs, null);
  assert.equal(uncosted.knownOriginalCogs, "10000.000000");
  assert.equal(uncosted.ingredientMargin, null);

  // 3. Valid zero-cost order (e.g. free promotional water / non-stock service fee) is FINAL 100.00% margin, NOT uncosted!
  const validZeroCost = computeProfitabilityReport({
    orders: [
      {
        id: "3",
        netRevenue: "10000.00",
        originalCogs: "0.000000",
        knownCogs: "0.000000",
        costingStatus: "FINAL",
      },
    ],
    refunds: [],
    costAdjustments: [],
    mode: "ADJUSTED",
  });
  assert.equal(validZeroCost.costCompleteness, "COMPLETE");
  assert.equal(validZeroCost.marginStatus, "FINAL");
  assert.equal(validZeroCost.selectedCogs, "0.000000");
  assert.equal(validZeroCost.ingredientMargin, "10000.00");
  assert.equal(validZeroCost.ingredientMarginPct, "100.00");
  assert.equal(validZeroCost.foodCostPct, "0.00");
});

test("T38: pure read-only Cost Simulator computes exact hypothetical deltas without mutating baseline map", () => {
  const baselineMap = new Map([
    [
      "10",
      {
        currentQty: "1000.000000",
        avgUnitCost: "200.0000000000",
        lastKnownCost: "200.0000000000",
        costReferenceUnitCost: null,
      },
    ],
    [
      "20",
      {
        currentQty: "1000.000000",
        avgUnitCost: "20.0000000000",
        lastKnownCost: "20.0000000000",
        costReferenceUnitCost: null,
      },
    ],
  ]);

  const sim = simulateRecipeCost({
    baselineInput: {
      yieldQty: "1",
      leaves: [
        { itemId: "10", qty: "20" }, // 4000
        { itemId: "20", qty: "200" }, // 4000 -> baseline HPP = 8000
      ],
      costBasisByItemId: baselineMap,
      sellingPrice: "25000.00",
    },
    ingredientCostOverrides: [{ itemId: "20", unitCost: "25.0000000000" }], // milk +5/ml => +1000 HPP
    sellingPriceOverride: "28000.00",
  });

  assert.equal(sim.readOnly, true);
  assert.equal(sim.baseline.unitCostDisplay, "8000.00");
  assert.equal(sim.simulated.unitCostDisplay, "9000.00");
  assert.equal(sim.unitCostDisplayDelta, "1000.00");
  assert.equal(sim.baseline.margin.ingredientMargin, "17000.00");
  assert.equal(sim.simulated.margin.ingredientMargin, "19000.00");
  assert.equal(sim.ingredientMarginDelta, "2000.00");
  // Baseline map remains strictly untouched!
  assert.equal(baselineMap.get("20").avgUnitCost, "20.0000000000");
});

test("T39: CSV export neutralizes spreadsheet formula injection while preserving safe negative decimals and RFC-4180 quoting", () => {
  assert.equal(sanitizeCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("-2+3|cmd"), "'-2+3|cmd");
  assert.equal(sanitizeCsvCell("@SUM(1+1)"), "'@SUM(1+1)");
  assert.equal(sanitizeCsvCell("\t=1+1"), "'\t=1+1");
  assert.equal(sanitizeCsvCell("\r=1+1"), "\"'\r=1+1\"");

  // Legitimate negative decimal numbers stay unprefixed numeric strings
  assert.equal(sanitizeCsvCell("-150.000000"), "-150.000000");
  assert.equal(sanitizeCsvCell("-500.00"), "-500.00");

  // RFC-4180 quoting for commas and double quotes
  assert.equal(sanitizeCsvCell('Kopi "Arabica", Aceh'), '"Kopi ""Arabica"", Aceh"');
  assert.equal(sanitizeCsvCell(null), "");

  const csv = serializeFormulaSafeCsv(
    ["SKU", "Name", "Qty"],
    [
      ["GP-MILK", '=HYPERLINK("http://evil.test","Click")', "-150.000000"],
    ],
  );
  assert.equal(
    csv,
    'SKU,Name,Qty\r\nGP-MILK,"\'=HYPERLINK(""http://evil.test"",""Click"")",-150.000000\r\n',
  );
});
