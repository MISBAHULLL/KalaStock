import {
  createPurchaseDraftSchema,
  ERROR_CODES,
  postOpeningBalanceSchema,
} from "@kalastock/contracts";
import { buildOpeningBalanceLines } from "../src/modules/purchasing/purchasing.helpers";

describe("KS-007 Unit 1: Purchasing Contracts & Opening Balance Line Builder", () => {
  it("validates createPurchaseDraftSchema requiring supplierId or supplierName (FR-PUR-001)", () => {
    expect(
      createPurchaseDraftSchema.safeParse({
        receivedAt: "2026-12-06T08:00:00+07:00",
        lines: [{ itemId: "9", quantity: "2", totalCost: "456000.00" }],
      }).success,
    ).toBe(false);

    expect(
      createPurchaseDraftSchema.safeParse({
        supplierName: "Toko Susu Jaya",
        receivedAt: "2026-12-06T08:00:00+07:00",
        lines: [{ itemId: "9", unitConversionId: "4", quantity: "2", totalCost: "456000.00" }],
      }).success,
    ).toBe(true);

    expect(
      postOpeningBalanceSchema.safeParse({
        effectiveAt: "2026-12-06T07:00:00+07:00",
        lines: [{ itemId: "9", quantity: "6000", totalCost: "120000.00" }],
      }).success,
    ).toBe(true);
  });

  it("buildOpeningBalanceLines maps valid STOCKED items to OPENING_IN posting lines", () => {
    const stockedIds = new Set<bigint>([9n, 12n]);
    const lines = buildOpeningBalanceLines(
      [
        { itemId: "9", quantity: "6000", totalCost: "120000.00" },
        { itemId: "12", quantity: "500", totalCost: "50000.00" },
      ],
      stockedIds,
    );

    expect(lines).toEqual([
      {
        itemId: 9n,
        direction: "IN",
        movementType: "OPENING_IN",
        qty: "6000",
        totalCost: "120000.00",
      },
      {
        itemId: 12n,
        direction: "IN",
        movementType: "OPENING_IN",
        qty: "500",
        totalCost: "50000.00",
      },
    ]);
  });

  it("buildOpeningBalanceLines rejects duplicate itemIds and non-STOCKED/inactive items", () => {
    const stockedIds = new Set<bigint>([9n]);

    expect(() =>
      buildOpeningBalanceLines(
        [
          { itemId: "9", quantity: "100", totalCost: "2000.00" },
          { itemId: "9", quantity: "50", totalCost: "1000.00" },
        ],
        stockedIds,
      ),
    ).toThrow(expect.objectContaining({ code: ERROR_CODES.VALIDATION_ERROR }));

    expect(() =>
      buildOpeningBalanceLines(
        [{ itemId: "99", quantity: "100", totalCost: "2000.00" }],
        stockedIds,
      ),
    ).toThrow(expect.objectContaining({ code: ERROR_CODES.VALIDATION_ERROR }));
  });
});
