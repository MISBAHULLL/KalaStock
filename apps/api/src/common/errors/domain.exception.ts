import { ERROR_HTTP_STATUS, type ErrorCode } from "@kalastock/contracts";

/**
 * Authoritative domain error thrown by use cases, pipes, or domain services.
 * Mapped to a consistent ApiError JSON envelope by GlobalHttpExceptionFilter.
 */
export class DomainException extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    details: Record<string, unknown> = {},
    statusCodeOverride?: number,
  ) {
    super(message);
    this.name = "DomainException";
    this.code = code;
    this.statusCode = statusCodeOverride ?? ERROR_HTTP_STATUS[code];
    this.details = details;
  }
}
