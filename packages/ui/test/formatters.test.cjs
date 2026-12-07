"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  formatIdrFromDecimalString,
  formatQuantityWithUnit,
  getStatusLabel,
  MISSING_COST_LABEL,
} = require("../dist/index.js");

describe("KS-017 Unit 1: Design System String-Safe Formatters & Status Labels (DESIGN_SYSTEM.md §5)", () => {
  it("displays 'Biaya belum lengkap' for null/undefined/blank cost, NEVER Rp0", () => {
    assert.equal(formatIdrFromDecimalString(null), MISSING_COST_LABEL);
    assert.equal(formatIdrFromDecimalString(undefined), MISSING_COST_LABEL);
    assert.equal(formatIdrFromDecimalString("   "), MISSING_COST_LABEL);
  });

  it("formats positive, zero, negative, fractional, and huge decimal strings without JS Number precision loss", () => {
    assert.equal(formatIdrFromDecimalString("0"), "Rp0");
    assert.equal(formatIdrFromDecimalString("0.000000"), "Rp0");
    assert.equal(formatIdrFromDecimalString("-0.00"), "Rp0");
    assert.equal(formatIdrFromDecimalString("24600.000000"), "Rp24.600");
    assert.equal(formatIdrFromDecimalString("-3000.000000"), "-Rp3.000");
    assert.equal(formatIdrFromDecimalString("19.2000000000"), "Rp19,20");
    assert.equal(formatIdrFromDecimalString("27.3333333333"), "Rp27,33");
    // Beyond JS Number.MAX_SAFE_INTEGER (9007199254740991) — string formatting preserves every digit!
    assert.equal(
      formatIdrFromDecimalString("900719925474099999.00"),
      "Rp900.719.925.474.099.999",
    );
  });

  it("formats quantities with units and resolves Indonesian status labels", () => {
    assert.equal(formatQuantityWithUnit("1250.500000", "ml"), "1.250,5 ml");
    assert.equal(formatQuantityWithUnit("-150.000000", "ml"), "-150 ml");
    assert.equal(getStatusLabel("UNCOSTED").label, "Biaya belum lengkap");
    assert.equal(getStatusLabel("PROVISIONAL").tone, "warning");
  });
});
