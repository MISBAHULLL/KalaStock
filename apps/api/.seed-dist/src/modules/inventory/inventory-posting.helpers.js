"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ERROR_CODES = exports.DomainException = void 0;
exports.computePayloadHash = computePayloadHash;
exports.sortUniqueItemIdsForLock = sortUniqueItemIdsForLock;
exports.assertIdempotencyPayloadMatch = assertIdempotencyPayloadMatch;
const node_crypto_1 = require("node:crypto");
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
function canonicalize(value) {
    if (typeof value === "bigint") {
        return value.toString();
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (Array.isArray(value)) {
        return value.map(canonicalize);
    }
    if (value !== null && typeof value === "object") {
        const sorted = {};
        for (const key of Object.keys(value).sort()) {
            const entry = value[key];
            if (entry !== undefined) {
                sorted[key] = canonicalize(entry);
            }
        }
        return sorted;
    }
    return value;
}
/**
 * Deterministic SHA-256 hash of a posting command payload for idempotency conflict detection (T21).
 */
function computePayloadHash(payload) {
    const canonicalJson = JSON.stringify(canonicalize(payload));
    return (0, node_crypto_1.createHash)("sha256").update(canonicalJson, "utf8").digest("hex");
}
function sortUniqueItemIdsForLock(itemIds) {
    return Array.from(new Set(itemIds)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
function assertIdempotencyPayloadMatch(existingHash, incomingHash) {
    if (existingHash !== incomingHash) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.IDEMPOTENCY_CONFLICT, "Idempotency-Key sudah digunakan untuk payload berbeda.");
    }
}
//# sourceMappingURL=inventory-posting.helpers.js.map