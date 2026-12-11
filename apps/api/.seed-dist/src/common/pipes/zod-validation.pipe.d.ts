import { type PipeTransform } from "@nestjs/common";
export interface ContractParseIssue {
    readonly path: readonly (string | number)[];
    readonly message: string;
}
export interface ContractSchema<TOutput> {
    safeParse(input: unknown): {
        readonly success: true;
        readonly data: TOutput;
    } | {
        readonly success: false;
        readonly error: {
            readonly issues: readonly ContractParseIssue[];
        };
    };
}
/**
 * Validates incoming NestJS controller payloads against a @kalastock/contracts Zod schema.
 * Converts validation failures into a standardized 422 VALIDATION_ERROR DomainException.
 */
export declare class ZodValidationPipe<TOutput> implements PipeTransform<unknown, TOutput> {
    private readonly schema;
    constructor(schema: ContractSchema<TOutput>);
    transform(value: unknown): TOutput;
}
//# sourceMappingURL=zod-validation.pipe.d.ts.map