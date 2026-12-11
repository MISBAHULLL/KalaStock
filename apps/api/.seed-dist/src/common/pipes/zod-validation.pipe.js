"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZodValidationPipe = void 0;
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../errors/domain.exception");
/**
 * Validates incoming NestJS controller payloads against a @kalastock/contracts Zod schema.
 * Converts validation failures into a standardized 422 VALIDATION_ERROR DomainException.
 */
class ZodValidationPipe {
    schema;
    constructor(schema) {
        this.schema = schema;
    }
    transform(value) {
        const parsed = this.schema.safeParse(value);
        if (!parsed.success) {
            const issues = parsed.error.issues.map((issue) => ({
                path: issue.path.join("."),
                message: issue.message,
            }));
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Validasi input gagal.", {
                issues,
            });
        }
        return parsed.data;
    }
}
exports.ZodValidationPipe = ZodValidationPipe;
//# sourceMappingURL=zod-validation.pipe.js.map