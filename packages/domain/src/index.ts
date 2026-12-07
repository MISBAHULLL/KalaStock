import Decimal from "decimal.js";

/**
 * Authoritative decimal precision per SDD §7: 50 significant digits, half-up rounding.
 */
export const KalaDecimal = Decimal.clone({
  precision: 50,
  rounding: Decimal.ROUND_HALF_UP,
});

export type DecimalValue = InstanceType<typeof KalaDecimal>;

export * from "./unit-conversion";
export * from "./inventory-valuation";
export * from "./negative-stock";
export * from "./recipe-bom";
export * from "./recipe-costing";
export * from "./production-valuation";
export * from "./reports-engine";
export * from "./csv-export";
