"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quantizeDecimal = exports.QUANTITY_SCALE = exports.parseStrictDecimal = exports.ERROR_CODES = exports.DomainException = void 0;
exports.buildProductionPostingLines = buildProductionPostingLines;
exports.summarizePostedProductionMovements = summarizePostedProductionMovements;
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "QUANTITY_SCALE", { enumerable: true, get: function () { return domain_1.QUANTITY_SCALE; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function buildProductionPostingLines(inputs, outputItemId, actualYieldQty) {
    if (inputs.length === 0) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Minimal satu bahan input produksi diperlukan.");
    }
    let actualYieldDec;
    try {
        actualYieldDec = (0, domain_1.parseStrictDecimal)(actualYieldQty, "actualYieldQty");
    }
    catch {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "actualYieldQty tidak valid.");
    }
    if (actualYieldDec.lt(0)) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "actualYieldQty tidak boleh negatif.");
    }
    const seen = new Set();
    const normalizedInputs = [];
    for (const line of inputs) {
        if (seen.has(line.itemId)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Duplikasi bahan input dalam satu batch produksi tidak diizinkan.");
        }
        if (line.itemId === outputItemId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Output item tidak boleh menjadi input dalam batch produksinya sendiri.");
        }
        let consumedDec;
        try {
            consumedDec = (0, domain_1.parseStrictDecimal)(line.consumedQty, "consumedQty");
        }
        catch {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "consumedQty tidak valid.");
        }
        if (consumedDec.lte(0)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "consumedQty harus lebih besar dari 0.");
        }
        seen.add(line.itemId);
        normalizedInputs.push({
            itemId: line.itemId,
            qty: (0, domain_1.quantizeDecimal)(consumedDec, domain_1.QUANTITY_SCALE),
        });
    }
    normalizedInputs.sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0));
    const lines = normalizedInputs.map((item) => ({
        itemId: item.itemId,
        direction: "OUT",
        movementType: "PRODUCTION_OUT",
        qty: item.qty,
    }));
    if (actualYieldDec.gt(0)) {
        lines.push({
            itemId: outputItemId,
            direction: "IN_FROM_OUTFLOW_TOTAL",
            movementType: "PRODUCTION_IN",
            qty: (0, domain_1.quantizeDecimal)(actualYieldDec, domain_1.QUANTITY_SCALE),
        });
    }
    return lines;
}
/**
 * Summarizes posted `PRODUCTION_OUT` movements into exact input cost snapshots and
 * authoritative T09/T10 valuation metrics.
 */
function summarizePostedProductionMovements(postedMovements, expectedYieldQty, actualYieldQty) {
    let totalInputCostAcc = new domain_1.KalaDecimal(0);
    const inputCostByItemId = new Map();
    for (const mv of postedMovements) {
        if (mv.movementType !== "PRODUCTION_OUT")
            continue;
        const costAbs = new domain_1.KalaDecimal(mv.valueDelta).abs();
        totalInputCostAcc = totalInputCostAcc.plus(costAbs);
        inputCostByItemId.set(mv.itemId, {
            unitCostSnapshot: mv.unitCostSnapshot,
            totalCost: costAbs.isZero() ? "0.000000" : (0, domain_1.quantizeDecimal)(costAbs, domain_1.VALUE_SCALE),
        });
    }
    const totalInputCost = totalInputCostAcc.isZero()
        ? "0.000000"
        : (0, domain_1.quantizeDecimal)(totalInputCostAcc, domain_1.VALUE_SCALE);
    const valuation = (0, domain_1.computeProductionBatchValuation)({
        totalInputCost,
        expectedYieldQty,
        actualYieldQty,
    });
    return { valuation, inputCostByItemId };
}
//# sourceMappingURL=production.helpers.js.map