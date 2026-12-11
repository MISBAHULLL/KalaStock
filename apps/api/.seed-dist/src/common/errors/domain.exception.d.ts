import { type ErrorCode } from "@kalastock/contracts";
/**
 * Authoritative domain error thrown by use cases, pipes, or domain services.
 * Mapped to a consistent ApiError JSON envelope by GlobalHttpExceptionFilter.
 */
export declare class DomainException extends Error {
    readonly code: ErrorCode;
    readonly statusCode: number;
    readonly details: Record<string, unknown>;
    constructor(code: ErrorCode, message: string, details?: Record<string, unknown>, statusCodeOverride?: number);
}
//# sourceMappingURL=domain.exception.d.ts.map