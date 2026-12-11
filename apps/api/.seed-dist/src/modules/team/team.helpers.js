"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REDACTED_AUDIT_VALUE = exports.SENSITIVE_AUDIT_KEY_PATTERN = void 0;
exports.assertLastOwnerProtected = assertLastOwnerProtected;
exports.redactAuditValue = redactAuditValue;
exports.redactAuditState = redactAuditState;
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
exports.SENSITIVE_AUDIT_KEY_PATTERN = /password|token|secret|authorization|cookie|apikey|api_key/i;
exports.REDACTED_AUDIT_VALUE = "[REDACTED]";
/**
 * Protects against removing or demoting the sole active OWNER of an organization (SDD §4).
 */
function assertLastOwnerProtected(params) {
    const wasActiveOwner = params.currentRole === permissions_1.ORG_ROLES.OWNER && params.currentStatus === "ACTIVE";
    const remainsActiveOwner = params.nextRole === permissions_1.ORG_ROLES.OWNER && params.nextStatus === "ACTIVE";
    if (wasActiveOwner && !remainsActiveOwner && params.activeOwnerCount <= 1) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Organisasi harus memiliki minimal satu OWNER aktif; owner terakhir tidak dapat diturunkan atau dinonaktifkan.", { activeOwnerCount: params.activeOwnerCount }, 422);
    }
}
function redactAuditValue(value) {
    if (value === null || value === undefined) {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => redactAuditValue(item));
    }
    if (typeof value === "object") {
        const result = {};
        for (const [key, entry] of Object.entries(value)) {
            result[key] = exports.SENSITIVE_AUDIT_KEY_PATTERN.test(key)
                ? exports.REDACTED_AUDIT_VALUE
                : redactAuditValue(entry);
        }
        return result;
    }
    return value;
}
function redactAuditState(raw) {
    if (raw === null || raw === undefined) {
        return null;
    }
    const redacted = redactAuditValue(raw);
    if (redacted && typeof redacted === "object" && !Array.isArray(redacted)) {
        return redacted;
    }
    return { value: redacted };
}
//# sourceMappingURL=team.helpers.js.map