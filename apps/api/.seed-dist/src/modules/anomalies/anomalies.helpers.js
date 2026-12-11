"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ERROR_CODES = exports.DomainException = void 0;
exports.assertValidAnomalyTransition = assertValidAnomalyTransition;
exports.deriveAnomalyAggregateStatuses = deriveAnomalyAggregateStatuses;
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function assertValidAnomalyTransition(currentStatus, _nextStatus) {
    if (currentStatus === "RESOLVED") {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Anomali yang sudah RESOLVED tidak dapat diubah kembali.");
    }
    if (currentStatus !== "OPEN" && currentStatus !== "INVESTIGATING") {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Status investigasi anomali saat ini tidak valid: ${currentStatus}.`);
    }
}
/**
 * Computes the separated Deficit Status and Cost Status for an anomaly (FR-NEG-012),
 * strictly independent from `stock_anomalies.investigation_status`.
 */
function deriveAnomalyAggregateStatuses(deficits) {
    if (deficits.length === 0) {
        return { deficitStatus: "SETTLED", costStatus: "FINAL" };
    }
    const allSettled = deficits.every((d) => d.status === "SETTLED");
    const anyTouched = deficits.some((d) => d.status === "PARTIAL" || d.status === "SETTLED");
    const deficitStatus = allSettled
        ? "SETTLED"
        : anyTouched
            ? "PARTIAL"
            : "OPEN";
    const hasOpenUncosted = deficits.some((d) => d.status !== "SETTLED" && d.consumptionCostStatus === "UNCOSTED");
    const hasOpenProvisional = deficits.some((d) => d.status !== "SETTLED" && d.consumptionCostStatus === "PROVISIONAL");
    const costStatus = hasOpenUncosted
        ? "UNCOSTED"
        : hasOpenProvisional
            ? "PROVISIONAL"
            : "FINAL";
    return { deficitStatus, costStatus };
}
//# sourceMappingURL=anomalies.helpers.js.map