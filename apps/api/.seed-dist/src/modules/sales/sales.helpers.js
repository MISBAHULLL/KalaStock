"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALUE_SCALE = exports.quantizeDecimal = exports.parseStrictDecimal = exports.KalaDecimal = exports.ERROR_CODES = exports.DomainException = exports.DISPLAY_AMOUNT_SCALE = void 0;
exports.buildCanonicalReceiptKey = buildCanonicalReceiptKey;
exports.computeReceiptFingerprint = computeReceiptFingerprint;
exports.computeSalesOrderTotalsAndCostingStatus = computeSalesOrderTotalsAndCostingStatus;
exports.computeSalesOrderItemOriginalCogs = computeSalesOrderItemOriginalCogs;
const node_crypto_1 = require("node:crypto");
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "DISPLAY_AMOUNT_SCALE", { enumerable: true, get: function () { return domain_1.DISPLAY_AMOUNT_SCALE; } });
Object.defineProperty(exports, "KalaDecimal", { enumerable: true, get: function () { return domain_1.KalaDecimal; } });
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
Object.defineProperty(exports, "VALUE_SCALE", { enumerable: true, get: function () { return domain_1.VALUE_SCALE; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
/**
 * Normalizes an external receipt number into a deterministic canonical key (SDD §5 & T17).
 */
function buildCanonicalReceiptKey(externalReceiptNo) {
    const normalized = externalReceiptNo.trim().replace(/\s+/g, " ").toUpperCase();
    if (normalized.length === 0) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Nomor struk tidak boleh kosong.");
    }
    return normalized;
}
/**
 * Computes a deterministic SHA-256 receipt fingerprint across canonicalized receipt content (T17, T18).
 * Preserves duplicate legitimate lines while remaining stable regardless of line insertion order.
 */
function computeReceiptFingerprint(input) {
    const normalizedLines = input.items
        .map((line) => ({
        itemId: line.isNonStock ? null : (line.itemId ?? null),
        isNonStock: line.isNonStock,
        qtySold: (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(line.qtySold, "qtySold"), 6),
        unitPrice: (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(line.unitPrice, "unitPrice"), 2),
        discount: (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(line.discount, "discount"), 2),
    }))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const canonical = JSON.stringify({
        outletId: input.outletId.toString(),
        sourceSystem: input.sourceSystem,
        canonicalReceiptKey: input.canonicalReceiptKey,
        soldAt: input.soldAt.toISOString(),
        items: normalizedLines,
    });
    return (0, node_crypto_1.createHash)("sha256").update(canonical, "utf8").digest("hex");
}
function computeSalesOrderTotalsAndCostingStatus(lines, consumptions) {
    let grossAcc = new domain_1.KalaDecimal(0);
    let discountAcc = new domain_1.KalaDecimal(0);
    for (const line of lines) {
        const qty = (0, domain_1.parseStrictDecimal)(line.qtySold, "qtySold");
        const unitPrice = (0, domain_1.parseStrictDecimal)(line.unitPrice, "unitPrice");
        const lineDiscount = (0, domain_1.parseStrictDecimal)(line.discount, "discount");
        const lineGross = qty.times(unitPrice);
        if (lineDiscount.gt(lineGross)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Diskon baris penjualan tidak boleh melebihi total bruto baris tersebut.");
        }
        grossAcc = grossAcc.plus(lineGross);
        discountAcc = discountAcc.plus(lineDiscount);
    }
    const netAcc = grossAcc.minus(discountAcc);
    let knownCogsAcc = new domain_1.KalaDecimal(0);
    let originalCogsAcc = new domain_1.KalaDecimal(0);
    let hasUncosted = false;
    let hasProvisional = false;
    for (const c of consumptions) {
        knownCogsAcc = knownCogsAcc.plus((0, domain_1.parseStrictDecimal)(c.knownCost, "knownCost"));
        if (c.costStatus === "UNCOSTED" || c.originalCost === null) {
            hasUncosted = true;
        }
        else {
            if (c.costStatus === "PROVISIONAL") {
                hasProvisional = true;
            }
            originalCogsAcc = originalCogsAcc.plus((0, domain_1.parseStrictDecimal)(c.originalCost, "originalCost"));
        }
    }
    const costingStatus = hasUncosted
        ? "UNCOSTED"
        : hasProvisional
            ? "PROVISIONAL"
            : "FINAL";
    return {
        grossRevenue: (0, domain_1.quantizeDecimal)(grossAcc, domain_1.DISPLAY_AMOUNT_SCALE),
        discount: (0, domain_1.quantizeDecimal)(discountAcc, domain_1.DISPLAY_AMOUNT_SCALE),
        netRevenue: (0, domain_1.quantizeDecimal)(netAcc, domain_1.DISPLAY_AMOUNT_SCALE),
        knownCogs: (0, domain_1.quantizeDecimal)(knownCogsAcc, domain_1.VALUE_SCALE),
        originalCogs: hasUncosted ? null : (0, domain_1.quantizeDecimal)(originalCogsAcc, domain_1.VALUE_SCALE),
        costingStatus,
    };
}
function computeSalesOrderItemOriginalCogs(consumptionsForLine) {
    if (consumptionsForLine.length === 0) {
        return "0.000000";
    }
    let acc = new domain_1.KalaDecimal(0);
    for (const c of consumptionsForLine) {
        if (c.costStatus === "UNCOSTED" || c.originalCost === null) {
            return null;
        }
        acc = acc.plus((0, domain_1.parseStrictDecimal)(c.originalCost, "originalCost"));
    }
    return (0, domain_1.quantizeDecimal)(acc, domain_1.VALUE_SCALE);
}
//# sourceMappingURL=sales.helpers.js.map