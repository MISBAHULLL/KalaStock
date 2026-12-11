"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALUE_SCALE = exports.quantizeDecimal = exports.QUANTITY_SCALE = exports.parseStrictDecimal = exports.ERROR_CODES = exports.DomainException = exports.DISPLAY_AMOUNT_SCALE = void 0;
exports.computeCorrectionSnapshotHash = computeCorrectionSnapshotHash;
exports.evaluateReversalSafety = evaluateReversalSafety;
exports.validateSalesRefundAmount = validateSalesRefundAmount;
const node_crypto_1 = require("node:crypto");
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "DISPLAY_AMOUNT_SCALE", { enumerable: true, get: function () { return domain_1.DISPLAY_AMOUNT_SCALE; } });
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "QUANTITY_SCALE", { enumerable: true, get: function () { return domain_1.QUANTITY_SCALE; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
Object.defineProperty(exports, "VALUE_SCALE", { enumerable: true, get: function () { return domain_1.VALUE_SCALE; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function computeCorrectionSnapshotHash(originalTransactionId, compensatingLines) {
    const canonical = {
        originalTransactionId: originalTransactionId.toString(),
        lines: compensatingLines.map((line) => ({
            itemId: line.itemId.toString(),
            direction: line.direction,
            movementType: line.movementType,
            qty: line.qty,
            ...(line.direction === "IN" ? { totalCost: line.totalCost } : {}),
            ...(line.direction === "IN" || line.direction === "OUT"
                ? { reversalOfId: line.reversalOfId?.toString() ?? null }
                : {}),
        })),
    };
    return (0, node_crypto_1.createHash)("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}
function evaluateReversalSafety(context) {
    const reasons = new Set();
    if (context.movements.length === 0) {
        reasons.add("NO_MOVEMENTS_TO_REVERSE");
    }
    if (context.alreadyReversed) {
        reasons.add("ALREADY_REVERSED");
    }
    if (context.hasSettlementAsReceipt) {
        reasons.add("DOWNSTREAM_SETTLEMENT_EXISTS");
    }
    if (context.hasDeficitOrSettlementAsSale) {
        reasons.add("DEFICIT_OR_SETTLEMENT_LINKED");
    }
    for (const m of context.movements) {
        if (m.movementType === "VALUE_ADJUSTMENT") {
            reasons.add("CONTAINS_VALUE_ADJUSTMENT");
        }
        const qtyDec = (0, domain_1.parseStrictDecimal)(m.qtyDelta, "qtyDelta");
        if (qtyDec.gt(0) && m.hasSubsequentMovementsOnItem) {
            reasons.add("DOWNSTREAM_MOVEMENTS_AFTER_RECEIPT");
        }
    }
    if (reasons.size > 0) {
        return {
            isSafe: false,
            blockingReasons: Array.from(reasons),
            compensatingLines: [],
        };
    }
    const compensatingLines = [];
    for (const m of context.movements) {
        const qtyDec = (0, domain_1.parseStrictDecimal)(m.qtyDelta, "qtyDelta");
        if (qtyDec.lt(0)) {
            const valueAbs = (0, domain_1.parseStrictDecimal)(m.valueDelta, "valueDelta").abs();
            compensatingLines.push({
                itemId: m.itemId,
                direction: "IN",
                movementType: "REVERSAL_IN",
                qty: (0, domain_1.quantizeDecimal)(qtyDec.abs(), domain_1.QUANTITY_SCALE),
                totalCost: valueAbs.isZero() ? "0.000000" : (0, domain_1.quantizeDecimal)(valueAbs, domain_1.VALUE_SCALE),
                reversalOfId: m.id,
            });
        }
        else if (qtyDec.gt(0)) {
            compensatingLines.push({
                itemId: m.itemId,
                direction: "OUT",
                movementType: "REVERSAL_OUT",
                qty: (0, domain_1.quantizeDecimal)(qtyDec, domain_1.QUANTITY_SCALE),
                reversalOfId: m.id,
            });
        }
    }
    return {
        isSafe: true,
        blockingReasons: [],
        compensatingLines,
    };
}
function validateSalesRefundAmount(netRevenue, alreadyRefundedTotal, requestedAmount) {
    const netDec = (0, domain_1.parseStrictDecimal)(netRevenue, "netRevenue");
    const prevRefundedDec = (0, domain_1.parseStrictDecimal)(alreadyRefundedTotal, "alreadyRefundedTotal");
    const reqDec = (0, domain_1.parseStrictDecimal)(requestedAmount, "requestedAmount");
    if (reqDec.lte(0)) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Nominal refund harus lebih besar dari 0.");
    }
    const nextTotalDec = prevRefundedDec.plus(reqDec);
    if (nextTotalDec.gt(netDec)) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Total refund tidak boleh melebihi netRevenue transaksi penjualan.");
    }
    const effectiveNetDec = netDec.minus(nextTotalDec);
    return {
        refundAmount: (0, domain_1.quantizeDecimal)(reqDec, domain_1.DISPLAY_AMOUNT_SCALE),
        totalRefundedAfter: (0, domain_1.quantizeDecimal)(nextTotalDec, domain_1.DISPLAY_AMOUNT_SCALE),
        effectiveNetRevenueAfterRefunds: effectiveNetDec.isZero()
            ? "0.00"
            : (0, domain_1.quantizeDecimal)(effectiveNetDec, domain_1.DISPLAY_AMOUNT_SCALE),
    };
}
//# sourceMappingURL=corrections.helpers.js.map