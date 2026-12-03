import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import { ERROR_CODES, type ApiError, type ErrorCode } from "@kalastock/contracts";
import { DomainException } from "../errors/domain.exception";
import type { HttpRequestWithId, HttpResponseLike } from "../http/request-id.middleware";

export interface MappedHttpError {
  readonly statusCode: number;
  readonly body: ApiError;
}

function mapHttpStatusToErrorCode(statusCode: number): ErrorCode {
  switch (statusCode) {
    case 401:
      return ERROR_CODES.UNAUTHENTICATED;
    case 403:
      return ERROR_CODES.TENANT_ACCESS_DENIED;
    case 404:
      return ERROR_CODES.NOT_FOUND;
    case 409:
      return ERROR_CODES.RECEIPT_CONFLICT;
    case 422:
      return ERROR_CODES.VALIDATION_ERROR;
    case 429:
      return ERROR_CODES.RATE_LIMITED;
    case 503:
      return ERROR_CODES.SERVICE_UNAVAILABLE;
    default:
      return ERROR_CODES.INTERNAL_ERROR;
  }
}

export function mapExceptionToApiError(
  exception: unknown,
  requestId: string,
): MappedHttpError {
  if (exception instanceof DomainException) {
    return {
      statusCode: exception.statusCode,
      body: {
        code: exception.code,
        message: exception.message,
        requestId,
        details: exception.details,
      },
    };
  }

  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    return {
      statusCode,
      body: {
        code: mapHttpStatusToErrorCode(statusCode),
        message: exception.message,
        requestId,
        details: {},
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Terjadi kesalahan internal pada server.",
      requestId,
      details: {},
    },
  };
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const httpCtx = host.switchToHttp();
    const request = httpCtx.getRequest<HttpRequestWithId>();
    const response = httpCtx.getResponse<HttpResponseLike>();

    const requestId = request.requestId ?? "unknown-request-id";
    const mapped = mapExceptionToApiError(exception, requestId);

    response.status(mapped.statusCode).json(mapped.body);
  }
}

// Re-export type agar mudah dipakai di helper/test
export type { ErrorCode };
