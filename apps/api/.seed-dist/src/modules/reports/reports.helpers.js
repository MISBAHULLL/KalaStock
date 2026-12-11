"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.summarizeInventoryReportTotals = summarizeInventoryReportTotals;
const domain_1 = require("@kalastock/domain");
function summarizeInventoryReportTotals(rows, canReadCost) {
    let positiveItemCount = 0;
    let lowStockItemCount = 0;
    let negativeItemCount = 0;
    let positiveValAcc = new domain_1.KalaDecimal(0);
    let negativeDeficitAcc = new domain_1.KalaDecimal(0);
    for (const row of rows) {
        const qty = new domain_1.KalaDecimal(row.currentQty);
        const reorder = new domain_1.KalaDecimal(row.reorderPointQty);
        if (qty.gt(0)) {
            positiveItemCount += 1;
        }
        else if (qty.lt(0)) {
            negativeItemCount += 1;
        }
        if (qty.gte(0) && (qty.eq(0) || (reorder.gt(0) && qty.lte(reorder)))) {
            lowStockItemCount += 1;
        }
        if (canReadCost) {
            const val = new domain_1.KalaDecimal(row.signedBookValue);
            if (val.gt(0)) {
                positiveValAcc = positiveValAcc.plus(val);
            }
            else if (val.lt(0)) {
                negativeDeficitAcc = negativeDeficitAcc.plus(val.abs());
            }
        }
    }
    return {
        totalItems: rows.length,
        positiveItemCount,
        lowStockItemCount,
        negativeItemCount,
        positiveStockValue: canReadCost ? (0, domain_1.quantizeDecimal)(positiveValAcc, domain_1.VALUE_SCALE) : null,
        negativeDeficitValue: canReadCost ? (0, domain_1.quantizeDecimal)(negativeDeficitAcc, domain_1.VALUE_SCALE) : null,
    };
}
//# sourceMappingURL=reports.helpers.js.map