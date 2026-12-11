"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALUE_SCALE = exports.quantizeDecimal = exports.QUANTITY_SCALE = exports.parseStrictDecimal = exports.KalaDecimal = exports.ERROR_CODES = exports.DomainException = void 0;
exports.computeApprovedSnapshotHash = computeApprovedSnapshotHash;
exports.planStockCountAdjustments = planStockCountAdjustments;
exports.buildWastePostingLines = buildWastePostingLines;
const node_crypto_1 = require("node:crypto");
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "KalaDecimal", { enumerable: true, get: function () { return domain_1.KalaDecimal; } });
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "QUANTITY_SCALE", { enumerable: true, get: function () { return domain_1.QUANTITY_SCALE; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
Object.defineProperty(exports, "VALUE_SCALE", { enumerable: true, get: function () { return domain_1.VALUE_SCALE; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function computeApprovedSnapshotHash(items) {
    const canonical = [...items]
        .sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
        .map((item) => ({
        itemId: item.itemId.toString(),
        baselineQty: item.baselineQty,
        baselineVersion: item.baselineVersion.toString(),
        physicalQty: item.physicalQty,
        approvedUnitCost: item.approvedUnitCost,
    }));
    return (0, node_crypto_1.createHash)("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}
function planStockCountAdjustments(items) {
    const sorted = [...items].sort((a, b) => a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0);
    const previews = [];
    const postingLines = [];
    const expectedVersions = new Map();
    for (const item of sorted) {
        if (item.physicalQty === null || item.physicalQty.trim() === "") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `physicalQty untuk item ${item.itemId.toString()} wajib diisi (T27: kosong tidak sah, 0 sah).`);
        }
        const physicalDec = (0, domain_1.parseStrictDecimal)(item.physicalQty, "physicalQty");
        if (physicalDec.lt(0)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "physicalQty tidak boleh negatif.");
        }
        const baselineDec = (0, domain_1.parseStrictDecimal)(item.baselineQty, "baselineQty");
        const varianceDec = physicalDec.minus(baselineDec);
        const baselineStr = baselineDec.isZero()
            ? "0.000000"
            : (0, domain_1.quantizeDecimal)(baselineDec, domain_1.QUANTITY_SCALE);
        const physicalStr = physicalDec.isZero()
            ? "0.000000"
            : (0, domain_1.quantizeDecimal)(physicalDec, domain_1.QUANTITY_SCALE);
        const varianceStr = varianceDec.isZero()
            ? "0.000000"
            : (0, domain_1.quantizeDecimal)(varianceDec, domain_1.QUANTITY_SCALE);
        expectedVersions.set(item.itemId, item.baselineVersion);
        if (varianceDec.isZero()) {
            previews.push({
                itemId: item.itemId.toString(),
                baselineQty: baselineStr,
                physicalQty: physicalStr,
                varianceQty: "0.000000",
                adjustmentDirection: "NONE",
            });
        }
        else if (varianceDec.lt(0)) {
            previews.push({
                itemId: item.itemId.toString(),
                baselineQty: baselineStr,
                physicalQty: physicalStr,
                varianceQty: varianceStr,
                adjustmentDirection: "OUT",
            });
            postingLines.push({
                itemId: item.itemId,
                direction: "OUT",
                movementType: "COUNT_ADJUSTMENT_OUT",
                qty: (0, domain_1.quantizeDecimal)(varianceDec.abs(), domain_1.QUANTITY_SCALE),
            });
        }
        else {
            const unitCostStr = item.approvedUnitCost ?? item.currentAvgUnitCost ?? item.lastKnownCost;
            if (unitCostStr === null) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.COST_BASIS_REQUIRED, `Basis biaya wajib tersedia untuk adjustment opname positif item ${item.itemId.toString()}.`);
            }
            const unitCostDec = (0, domain_1.parseStrictDecimal)(unitCostStr, "unitCost");
            if (unitCostDec.lt(0)) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Basis biaya opname positif tidak boleh negatif.");
            }
            const totalCostDec = varianceDec.times(unitCostDec);
            const totalCostStr = totalCostDec.isZero()
                ? "0.000000"
                : (0, domain_1.quantizeDecimal)(totalCostDec, domain_1.VALUE_SCALE);
            previews.push({
                itemId: item.itemId.toString(),
                baselineQty: baselineStr,
                physicalQty: physicalStr,
                varianceQty: varianceStr,
                adjustmentDirection: "IN",
            });
            postingLines.push({
                itemId: item.itemId,
                direction: "IN",
                movementType: "COUNT_ADJUSTMENT_IN",
                qty: (0, domain_1.quantizeDecimal)(varianceDec, domain_1.QUANTITY_SCALE),
                totalCost: totalCostStr,
            });
        }
    }
    return {
        previews,
        postingLines,
        expectedVersions,
        snapshotHash: computeApprovedSnapshotHash(sorted),
    };
}
function buildWastePostingLines(reason, leaves) {
    if (leaves.length === 0) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Minimal satu item bahan diperlukan untuk pencatatan waste.");
    }
    const movementType = reason === "INTERNAL_USE" ? "INTERNAL_USE_OUT" : "WASTE_OUT";
    const qtyByItem = new Map();
    for (const leaf of leaves) {
        const qtyDec = (0, domain_1.parseStrictDecimal)(leaf.qty, "qty");
        if (qtyDec.lte(0)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Kuantitas waste harus lebih besar dari 0.");
        }
        const prev = qtyByItem.get(leaf.itemId) ?? new domain_1.KalaDecimal(0);
        qtyByItem.set(leaf.itemId, prev.plus(qtyDec));
    }
    const sortedIds = Array.from(qtyByItem.keys()).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    return sortedIds.map((itemId) => ({
        itemId,
        direction: "OUT",
        movementType,
        qty: (0, domain_1.quantizeDecimal)(qtyByItem.get(itemId), domain_1.QUANTITY_SCALE),
    }));
}
//# sourceMappingURL=reconciliation.helpers.js.map