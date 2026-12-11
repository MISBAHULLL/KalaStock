"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DomainException = void 0;
const contracts_1 = require("@kalastock/contracts");
/**
 * Authoritative domain error thrown by use cases, pipes, or domain services.
 * Mapped to a consistent ApiError JSON envelope by GlobalHttpExceptionFilter.
 */
class DomainException extends Error {
    code;
    statusCode;
    details;
    constructor(code, message, details = {}, statusCodeOverride) {
        super(message);
        this.name = "DomainException";
        this.code = code;
        this.statusCode = statusCodeOverride ?? contracts_1.ERROR_HTTP_STATUS[code];
        this.details = details;
    }
}
exports.DomainException = DomainException;
//# sourceMappingURL=domain.exception.js.map