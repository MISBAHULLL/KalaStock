import { type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import { type ApiError, type ErrorCode } from "@kalastock/contracts";
export interface MappedHttpError {
    readonly statusCode: number;
    readonly body: ApiError;
}
export declare function mapExceptionToApiError(exception: unknown, requestId: string): MappedHttpError;
export declare class GlobalHttpExceptionFilter implements ExceptionFilter {
    catch(exception: unknown, host: ArgumentsHost): void;
}
export type { ErrorCode };
//# sourceMappingURL=global-http-exception.filter.d.ts.map