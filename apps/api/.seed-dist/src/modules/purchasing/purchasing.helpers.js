"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DomainCalculationError = exports.convertPurchaseToBaseUnit = exports.ERROR_CODES = exports.DomainException = void 0;
exports.buildOpeningBalanceLines = buildOpeningBalanceLines;
exports.buildPurchaseDraftLines = buildPurchaseDraftLines;
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "convertPurchaseToBaseUnit", { enumerable: true, get: function () { return domain_1.convertPurchaseToBaseUnit; } });
Object.defineProperty(exports, "DomainCalculationError", { enumerable: true, get: function () { return domain_1.DomainCalculationError; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function buildOpeningBalanceLines(lines, stockedItemIds) {
    const seen = new Set();
    const result = [];
    for (const line of lines) {
        const itemId = BigInt(line.itemId);
        if (seen.has(itemId)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Duplikasi item dalam satu opening balance tidak diizinkan.");
        }
        if (!stockedItemIds.has(itemId)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua item opening balance harus aktif dan bertipe STOCKED.");
        }
        seen.add(itemId);
        result.push({
            itemId,
            direction: "IN",
            movementType: "OPENING_IN",
            qty: line.quantity,
            totalCost: line.totalCost,
        });
    }
    return result;
}
function buildPurchaseDraftLines(lines, itemMap, conversionMap) {
    const resolved = [];
    for (const line of lines) {
        const item = itemMap.get(BigInt(line.itemId));
        if (!item || !item.isActive || item.fulfillmentMode !== "STOCKED") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Item pembelian harus aktif dan bertipe STOCKED.");
        }
        let unitConversionId = null;
        let toBaseMultiplier = "1";
        if (line.unitConversionId) {
            const conv = conversionMap.get(BigInt(line.unitConversionId));
            if (!conv || !conv.isActive || conv.itemId !== item.id) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.INVALID_UNIT_CONVERSION, "Konversi satuan tidak valid untuk item ini.");
            }
            unitConversionId = conv.id;
            toBaseMultiplier = conv.toBaseMultiplier;
        }
        let calc;
        try {
            calc = (0, domain_1.convertPurchaseToBaseUnit)({
                purchaseQty: line.quantity,
                toBaseMultiplier,
                totalCost: line.totalCost,
                baseUnit: item.baseUnit,
            });
        }
        catch (err) {
            if (err instanceof domain_1.DomainCalculationError) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.INVALID_UNIT_CONVERSION, err.message);
            }
            throw err;
        }
        resolved.push({
            itemId: item.id,
            unitConversionId,
            conversionSnapshot: calc.conversionSnapshot,
            qtyPurchased: line.quantity,
            baseQtyAdded: calc.baseQtyAdded,
            totalCost: line.totalCost,
            unitCost: calc.unitCost,
        });
    }
    return resolved;
}
//# sourceMappingURL=purchasing.helpers.js.map