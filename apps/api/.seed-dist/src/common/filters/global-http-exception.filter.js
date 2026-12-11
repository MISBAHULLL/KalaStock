"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GlobalHttpExceptionFilter = void 0;
exports.mapExceptionToApiError = mapExceptionToApiError;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../errors/domain.exception");
function mapHttpStatusToErrorCode(statusCode) {
    switch (statusCode) {
        case 401:
            return contracts_1.ERROR_CODES.UNAUTHENTICATED;
        case 403:
            return contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED;
        case 404:
            return contracts_1.ERROR_CODES.NOT_FOUND;
        case 409:
            return contracts_1.ERROR_CODES.RECEIPT_CONFLICT;
        case 422:
            return contracts_1.ERROR_CODES.VALIDATION_ERROR;
        case 429:
            return contracts_1.ERROR_CODES.RATE_LIMITED;
        case 503:
            return contracts_1.ERROR_CODES.SERVICE_UNAVAILABLE;
        default:
            return contracts_1.ERROR_CODES.INTERNAL_ERROR;
    }
}
function mapExceptionToApiError(exception, requestId) {
    if (exception instanceof domain_exception_1.DomainException) {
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
    if (exception instanceof common_1.HttpException) {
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
            code: contracts_1.ERROR_CODES.INTERNAL_ERROR,
            message: "Terjadi kesalahan internal pada server.",
            requestId,
            details: {},
        },
    };
}
let GlobalHttpExceptionFilter = class GlobalHttpExceptionFilter {
    catch(exception, host) {
        const httpCtx = host.switchToHttp();
        const request = httpCtx.getRequest();
        const response = httpCtx.getResponse();
        const requestId = request.requestId ?? "unknown-request-id";
        const mapped = mapExceptionToApiError(exception, requestId);
        response.status(mapped.statusCode).json(mapped.body);
    }
};
exports.GlobalHttpExceptionFilter = GlobalHttpExceptionFilter;
exports.GlobalHttpExceptionFilter = GlobalHttpExceptionFilter = __decorate([
    (0, common_1.Catch)()
], GlobalHttpExceptionFilter);
//# sourceMappingURL=global-http-exception.filter.js.map