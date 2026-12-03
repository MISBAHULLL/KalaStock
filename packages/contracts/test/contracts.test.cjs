const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  apiErrorSchema,
  idStringSchema,
  isoTimestampSchema,
  quantityDecimalSchema,
  signedBalanceDecimalSchema,
  unitCostDecimalSchema,
  currencyDecimalSchema,
  cursorPageQuerySchema,
  createCursorPageSchema,
} = require("../dist/index.js");

describe("KS-003 Unit 1: Contract Primitives, Pagination & Error Envelope", () => {
  it("validates canonical API error envelope and HTTP status mapping", () => {
    const parsed = apiErrorSchema.parse({
      code: ERROR_CODES.STOCK_COUNT_CONFLICT,
      message: "Stok berubah. Hitung ulang.",
      requestId: "req-abc-123",
    });

    assert.deepEqual(parsed.details, {});
    assert.equal(ERROR_HTTP_STATUS[parsed.code], 409);
  });

  it("validates positive BIGINT ID strings and rejects numbers or leading zeros", () => {
    assert.equal(idStringSchema.safeParse("123").success, true);
    assert.equal(idStringSchema.safeParse("0").success, false);
    assert.equal(idStringSchema.safeParse("012").success, false);
    assert.equal(idStringSchema.safeParse(123).success, false);
  });

  it("validates ISO 8601 timestamps only when timezone offset is present", () => {
    assert.equal(isoTimestampSchema.safeParse("2026-12-02T08:00:00+07:00").success, true);
    assert.equal(isoTimestampSchema.safeParse("2026-12-02T01:00:00Z").success, true);
    assert.equal(isoTimestampSchema.safeParse("2026-12-02T08:00:00").success, false);
  });

  it("validates cursor pagination query defaults and bounds", () => {
    const defaults = cursorPageQuerySchema.parse({});
    assert.equal(defaults.limit, 50);
    assert.equal(defaults.cursor, undefined);

    assert.equal(cursorPageQuerySchema.safeParse({ limit: 201 }).success, false);

    const itemPageSchema = createCursorPageSchema(idStringSchema);
    const page = itemPageSchema.parse({ items: ["1", "2"], nextCursor: null });
    assert.equal(page.items.length, 2);
  });

  it("validates positive quantity decimal strings (6dp) and rejects JS numbers / bad formats", () => {
    assert.equal(quantityDecimalSchema.safeParse("2").success, true);
    assert.equal(quantityDecimalSchema.safeParse("150.500000").success, true);
    assert.equal(quantityDecimalSchema.safeParse("0.000001").success, true);

    assert.equal(quantityDecimalSchema.safeParse(150).success, false);
    assert.equal(quantityDecimalSchema.safeParse("0").success, false);
    assert.equal(quantityDecimalSchema.safeParse("-10").success, false);
    assert.equal(quantityDecimalSchema.safeParse("10.1234567").success, false);
    assert.equal(quantityDecimalSchema.safeParse("1e5").success, false);
    assert.equal(quantityDecimalSchema.safeParse("007").success, false);
    assert.equal(quantityDecimalSchema.safeParse(" 10").success, false);
    assert.equal(quantityDecimalSchema.safeParse("10.").success, false);
    assert.equal(quantityDecimalSchema.safeParse(".5").success, false);
  });

  it("validates signed balances, unit costs (10dp), and currency totals (2dp)", () => {
    assert.equal(signedBalanceDecimalSchema.safeParse("-150.000000").success, true);
    assert.equal(signedBalanceDecimalSchema.safeParse("0").success, true);
    assert.equal(signedBalanceDecimalSchema.safeParse("-0").success, false);
    assert.equal(signedBalanceDecimalSchema.safeParse("-0.00").success, false);

    assert.equal(unitCostDecimalSchema.safeParse("27.3333333333").success, true);
    assert.equal(unitCostDecimalSchema.safeParse("27.33333333331").success, false);

    assert.equal(currencyDecimalSchema.safeParse("456000.00").success, true);
    assert.equal(currencyDecimalSchema.safeParse("456000.001").success, false);
  });
});
