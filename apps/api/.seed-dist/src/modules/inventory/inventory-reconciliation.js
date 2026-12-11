"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALUE_SCALE = exports.quantizeDecimal = exports.QUANTITY_SCALE = exports.KalaDecimal = void 0;
exports.detectLedgerDiscrepancies = detectLedgerDiscrepancies;
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "KalaDecimal", { enumerable: true, get: function () { return domain_1.KalaDecimal; } });
Object.defineProperty(exports, "QUANTITY_SCALE", { enumerable: true, get: function () { return domain_1.QUANTITY_SCALE; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
Object.defineProperty(exports, "VALUE_SCALE", { enumerable: true, get: function () { return domain_1.VALUE_SCALE; } });
function detectLedgerDiscrepancies(projections, ledgerAggregates) {
    const projByItem = new Map();
    for (const p of projections) {
        projByItem.set(p.itemId, p);
    }
    const ledgerByItem = new Map();
    for (const l of ledgerAggregates) {
        ledgerByItem.set(l.itemId, l);
    }
    const allItemIds = Array.from(new Set([...projByItem.keys(), ...ledgerByItem.keys()])).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const discrepancies = [];
    for (const itemId of allItemIds) {
        const proj = projByItem.get(itemId);
        const ledger = ledgerByItem.get(itemId);
        const projectedQty = new domain_1.KalaDecimal(proj?.currentQty ?? "0");
        const ledgerQty = new domain_1.KalaDecimal(ledger?.sumQtyDelta ?? "0");
        const projectedValue = new domain_1.KalaDecimal(proj?.signedBookValue ?? "0");
        const ledgerValue = new domain_1.KalaDecimal(ledger?.sumValueDelta ?? "0");
        const qtyDiff = projectedQty.minus(ledgerQty);
        const valueDiff = projectedValue.minus(ledgerValue);
        if (!qtyDiff.isZero() || !valueDiff.isZero()) {
            discrepancies.push({
                itemId: itemId.toString(),
                projectedQty: (0, domain_1.quantizeDecimal)(projectedQty, domain_1.QUANTITY_SCALE),
                ledgerQty: (0, domain_1.quantizeDecimal)(ledgerQty, domain_1.QUANTITY_SCALE),
                qtyDiff: (0, domain_1.quantizeDecimal)(qtyDiff, domain_1.QUANTITY_SCALE),
                projectedValue: (0, domain_1.quantizeDecimal)(projectedValue, domain_1.VALUE_SCALE),
                ledgerValue: (0, domain_1.quantizeDecimal)(ledgerValue, domain_1.VALUE_SCALE),
                valueDiff: (0, domain_1.quantizeDecimal)(valueDiff, domain_1.VALUE_SCALE),
            });
        }
    }
    return discrepancies;
}
//# sourceMappingURL=inventory-reconciliation.js.map