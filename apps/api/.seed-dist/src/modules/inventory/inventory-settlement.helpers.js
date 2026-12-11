"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALUE_SCALE = exports.quantizeDecimal = exports.parseStrictDecimal = exports.KalaDecimal = exports.ERROR_CODES = exports.DomainException = void 0;
exports.planSettlementLedgerEntries = planSettlementLedgerEntries;
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "KalaDecimal", { enumerable: true, get: function () { return domain_1.KalaDecimal; } });
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
Object.defineProperty(exports, "VALUE_SCALE", { enumerable: true, get: function () { return domain_1.VALUE_SCALE; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function planSettlementLedgerEntries(currentBalance, receiptMovementType, settlement) {
    const preValue = (0, domain_1.parseStrictDecimal)(currentBalance.signedBookValue, "signedBookValue");
    const receiptVal = (0, domain_1.parseStrictDecimal)(settlement.receiptValueDelta, "receiptValueDelta");
    const adjVal = (0, domain_1.parseStrictDecimal)(settlement.totalInventoryValueAdjustment, "totalInventoryValueAdjustment");
    const expectedFinalValue = (0, domain_1.parseStrictDecimal)(settlement.nextBalance.signedBookValue, "nextBalance.signedBookValue");
    const computedFinalValue = preValue.plus(receiptVal).plus(adjVal);
    if (!computedFinalValue.equals(expectedFinalValue)) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.INTERNAL_ERROR, "Pelanggaran konservasi nilai buku pada rencana ledger settlement.");
    }
    const valueAfterReceiptDec = preValue.plus(receiptVal);
    const valueAfterReceipt = valueAfterReceiptDec.isZero()
        ? "0.000000"
        : (0, domain_1.quantizeDecimal)(valueAfterReceiptDec, domain_1.VALUE_SCALE);
    const entries = [
        {
            movementType: receiptMovementType,
            qtyDelta: settlement.receiptQtyDelta,
            valueDelta: settlement.receiptValueDelta,
            balanceAfter: settlement.nextBalance.currentQty,
            valueAfter: valueAfterReceipt,
            unitCostSnapshot: settlement.receiptUnitCost,
            isReceiptMovement: true,
        },
    ];
    if (!adjVal.isZero()) {
        entries.push({
            movementType: "VALUE_ADJUSTMENT",
            qtyDelta: "0.000000",
            valueDelta: settlement.totalInventoryValueAdjustment,
            balanceAfter: settlement.nextBalance.currentQty,
            valueAfter: settlement.nextBalance.signedBookValue,
            unitCostSnapshot: null,
            isReceiptMovement: false,
        });
    }
    return entries;
}
//# sourceMappingURL=inventory-settlement.helpers.js.map