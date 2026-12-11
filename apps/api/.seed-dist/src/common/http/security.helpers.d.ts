export interface RateLimitEvaluation {
    readonly allowed: boolean;
    readonly remaining: number;
    readonly retryAfterSeconds: number;
    readonly activeTimestampsMs: readonly number[];
}
export declare const DEFAULT_ALLOWED_ORIGINS: readonly string[];
/**
 * Parses `ALLOWED_ORIGINS` comma-separated environment variable into normalized origins.
 */
export declare function parseAllowedOrigins(rawEnv?: string): readonly string[];
/**
 * Validates the browser `Origin` header on state-changing HTTP methods (T39 CSRF protection).
 * Non-browser/server-to-server calls without an `Origin` header are allowed (session cookie + SameSite=Lax still applies).
 */
export declare function isAllowedCsrfOrigin(originHeader: string | undefined, allowedOrigins: readonly string[]): boolean;
export declare function evaluateSlidingWindowRateLimit(timestampsMs: readonly number[], nowMs: number, windowMs: number, maxRequests: number): RateLimitEvaluation;
//# sourceMappingURL=security.helpers.d.ts.map