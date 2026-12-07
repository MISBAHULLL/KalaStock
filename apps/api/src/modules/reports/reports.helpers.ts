import { KalaDecimal, quantizeDecimal, VALUE_SCALE } from "@kalastock/domain";

export interface InventoryReportRowInput {
  readonly currentQty: string;
  readonly reorderPointQty: string;
  readonly signedBookValue: string;
}

export interface InventoryReportTotals {
  readonly totalItems: number;
  readonly positiveItemCount: number;
  readonly lowStockItemCount: number;
  readonly negativeItemCount: number;
  /** Sum of positive signedBookValue (6 dp string), or null when `canReadCost` is false (T36). */
  readonly positiveStockValue: string | null;
  /** Sum of |negative signedBookValue| (6 dp string), or null when `canReadCost` is false (T36). */
  readonly negativeDeficitValue: string | null;
}

export function summarizeInventoryReportTotals(
  rows: readonly InventoryReportRowInput[],
  canReadCost: boolean,
): InventoryReportTotals {
  let positiveItemCount = 0;
  let lowStockItemCount = 0;
  let negativeItemCount = 0;
  let positiveValAcc = new KalaDecimal(0);
  let negativeDeficitAcc = new KalaDecimal(0);

  for (const row of rows) {
    const qty = new KalaDecimal(row.currentQty);
    const reorder = new KalaDecimal(row.reorderPointQty);

    if (qty.gt(0)) {
      positiveItemCount += 1;
    } else if (qty.lt(0)) {
      negativeItemCount += 1;
    }

    if (qty.gte(0) && (qty.eq(0) || (reorder.gt(0) && qty.lte(reorder)))) {
      lowStockItemCount += 1;
    }

    if (canReadCost) {
      const val = new KalaDecimal(row.signedBookValue);
      if (val.gt(0)) {
        positiveValAcc = positiveValAcc.plus(val);
      } else if (val.lt(0)) {
        negativeDeficitAcc = negativeDeficitAcc.plus(val.abs());
      }
    }
  }

  return {
    totalItems: rows.length,
    positiveItemCount,
    lowStockItemCount,
    negativeItemCount,
    positiveStockValue: canReadCost ? quantizeDecimal(positiveValAcc, VALUE_SCALE) : null,
    negativeDeficitValue: canReadCost ? quantizeDecimal(negativeDeficitAcc, VALUE_SCALE) : null,
  };
}
