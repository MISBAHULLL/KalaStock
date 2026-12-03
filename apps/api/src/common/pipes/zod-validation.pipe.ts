import { type PipeTransform } from "@nestjs/common";
import { ERROR_CODES } from "@kalastock/contracts";
import { DomainException } from "../errors/domain.exception";

export interface ContractParseIssue {
  readonly path: readonly (string | number)[];
  readonly message: string;
}

export interface ContractSchema<TOutput> {
  safeParse(
    input: unknown,
  ):
    | { readonly success: true; readonly data: TOutput }
    | { readonly success: false; readonly error: { readonly issues: readonly ContractParseIssue[] } };
}

/**
 * Validates incoming NestJS controller payloads against a @kalastock/contracts Zod schema.
 * Converts validation failures into a standardized 422 VALIDATION_ERROR DomainException.
 */
export class ZodValidationPipe<TOutput> implements PipeTransform<unknown, TOutput> {
  constructor(private readonly schema: ContractSchema<TOutput>) {}

  transform(value: unknown): TOutput {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Validasi input gagal.", {
        issues,
      });
    }
    return parsed.data;
  }
}
