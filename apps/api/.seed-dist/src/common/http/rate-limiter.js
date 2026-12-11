"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SlidingWindowRateLimiter = void 0;
/**
 * In-memory sliding-window rate limiter for brute-force protection on
 * /auth/login and /auth/recovery (SDD §4, T39).
 */
class SlidingWindowRateLimiter {
    maxAttempts;
    windowMs;
    buckets = new Map();
    constructor(maxAttempts, windowMs) {
        this.maxAttempts = maxAttempts;
        this.windowMs = windowMs;
    }
    checkAndConsume(key, nowMs = Date.now()) {
        const cutoff = nowMs - this.windowMs;
        const existing = this.buckets.get(key) ?? [];
        const recent = existing.filter((ts) => ts > cutoff);
        if (recent.length >= this.maxAttempts) {
            this.buckets.set(key, recent);
            const oldestTs = recent[0] ?? nowMs;
            const remainingMs = oldestTs + this.windowMs - nowMs;
            const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
            return { allowed: false, remaining: 0, retryAfterSeconds };
        }
        recent.push(nowMs);
        this.buckets.set(key, recent);
        return {
            allowed: true,
            remaining: this.maxAttempts - recent.length,
            retryAfterSeconds: 0,
        };
    }
    /**
     * Exposed for unit testing/cleanup without leaking internal Map reference.
     */
    clear() {
        this.buckets.clear();
    }
}
exports.SlidingWindowRateLimiter = SlidingWindowRateLimiter;
//# sourceMappingURL=rate-limiter.js.map