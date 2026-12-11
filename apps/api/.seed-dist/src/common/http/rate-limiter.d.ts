export interface RateLimitResult {
    readonly allowed: boolean;
    readonly remaining: number;
    readonly retryAfterSeconds: number;
}
/**
 * In-memory sliding-window rate limiter for brute-force protection on
 * /auth/login and /auth/recovery (SDD §4, T39).
 */
export declare class SlidingWindowRateLimiter {
    readonly maxAttempts: number;
    readonly windowMs: number;
    private readonly buckets;
    constructor(maxAttempts: number, windowMs: number);
    checkAndConsume(key: string, nowMs?: number): RateLimitResult;
    /**
     * Exposed for unit testing/cleanup without leaking internal Map reference.
     */
    clear(): void;
}
//# sourceMappingURL=rate-limiter.d.ts.map