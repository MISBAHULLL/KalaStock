"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../src/common/errors/domain.exception");
const global_http_exception_filter_1 = require("../src/common/filters/global-http-exception.filter");
const zod_validation_pipe_1 = require("../src/common/pipes/zod-validation.pipe");
describe("KS-003 Unit 2: DomainException, ZodValidationPipe & GlobalHttpExceptionFilter", () => {
    it("ZodValidationPipe returns valid data and throws 422 VALIDATION_ERROR DomainException on invalid input", () => {
        const pipe = new zod_validation_pipe_1.ZodValidationPipe(contracts_1.quantityDecimalSchema);
        expect(pipe.transform("12.500000")).toBe("12.500000");
        let caught;
        try {
            pipe.transform("-5");
        }
        catch (err) {
            caught = err;
        }
        expect(caught).toBeInstanceOf(domain_exception_1.DomainException);
        const domainErr = caught;
        expect(domainErr.code).toBe(contracts_1.ERROR_CODES.VALIDATION_ERROR);
        expect(domainErr.statusCode).toBe(422);
        expect(Array.isArray(domainErr.details["issues"])).toBe(true);
    });
    it("maps DomainException to exact statusCode, code, message, requestId, and details", () => {
        const err = new domain_exception_1.DomainException(contracts_1.ERROR_CODES.STOCK_COUNT_CONFLICT, "Stok berubah. Hitung ulang.", { itemId: "9" });
        const mapped = (0, global_http_exception_filter_1.mapExceptionToApiError)(err, "req-001");
        expect(mapped.statusCode).toBe(409);
        expect(mapped.body).toEqual({
            code: contracts_1.ERROR_CODES.STOCK_COUNT_CONFLICT,
            message: "Stok berubah. Hitung ulang.",
            requestId: "req-001",
            details: { itemId: "9" },
        });
    });
    it("maps NestJS built-in HttpException (401/403/404) to canonical ErrorCode", () => {
        const unauthorized = (0, global_http_exception_filter_1.mapExceptionToApiError)(new common_1.UnauthorizedException("Sesi habis"), "req-401");
        expect(unauthorized.statusCode).toBe(401);
        expect(unauthorized.body.code).toBe(contracts_1.ERROR_CODES.UNAUTHENTICATED);
        const forbidden = (0, global_http_exception_filter_1.mapExceptionToApiError)(new common_1.ForbiddenException("Akses ditolak"), "req-403");
        expect(forbidden.statusCode).toBe(403);
        expect(forbidden.body.code).toBe(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED);
        const notFound = (0, global_http_exception_filter_1.mapExceptionToApiError)(new common_1.NotFoundException("Item tidak ditemukan"), "req-404");
        expect(notFound.statusCode).toBe(404);
        expect(notFound.body.code).toBe(contracts_1.ERROR_CODES.NOT_FOUND);
    });
    it("masks unexpected internal errors as 500 INTERNAL_ERROR without leaking raw message or stack trace", () => {
        const rawDbError = new Error("FATAL: password authentication failed for user kalastock_app");
        const mapped = (0, global_http_exception_filter_1.mapExceptionToApiError)(rawDbError, "req-500");
        expect(mapped.statusCode).toBe(500);
        expect(mapped.body.code).toBe(contracts_1.ERROR_CODES.INTERNAL_ERROR);
        expect(mapped.body.requestId).toBe("req-500");
        expect(mapped.body.message).toBe("Terjadi kesalahan internal pada server.");
        expect(mapped.body.message).not.toContain("password");
        expect(mapped.body.details).toEqual({});
    });
});
//# sourceMappingURL=ks003-error-filter.unit.spec.js.map