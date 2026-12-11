"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ALLOWED_ORIGINS = void 0;
exports.parseAllowedOrigins = parseAllowedOrigins;
exports.isAllowedCsrfOrigin = isAllowedCsrfOrigin;
exports.evaluateSlidingWindowRateLimit = evaluateSlidingWindowRateLimit;
exports.DEFAULT_ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
];
/**
 * Parses `ALLOWED_ORIGINS` comma-separated environment variable into normalized origins.
 */
function parseAllowedOrigins(rawEnv) {
    if (!rawEnv || rawEnv.trim().length === 0) {
        return exports.DEFAULT_ALLOWED_ORIGINS;
    }
    return rawEnv
        .split(",")
        .map((o) => o.trim().replace(/\/+$/, ""))
        .filter((o) => o.length > 0);
}
/**
 * Validates the browser `Origin` header on state-changing HTTP methods (T39 CSRF protection).
 * Non-browser/server-to-server calls without an `Origin` header are allowed (session cookie + SameSite=Lax still applies).
 */
function isAllowedCsrfOrigin(originHeader, allowedOrigins) {
    if (!originHeader || originHeader.trim().length === 0) {
        return true;
    }
    const normalized = originHeader.trim().replace(/\/+$/, "");
    return allowedOrigins.includes(normalized);
}
function evaluateSlidingWindowRateLimit(timestampsMs, nowMs, windowMs, maxRequests) {
    const windowStart = nowMs - windowMs;
    const recent = timestampsMs.filter((ts) => ts > windowStart);
    if (recent.length >= maxRequests) {
        const oldest = recent[0];
        const waitMs = Math.max(1_000, oldest + windowMs - nowMs);
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: Math.ceil(waitMs / 1_000),
            activeTimestampsMs: recent,
        };
    }
    const activeTimestampsMs = [...recent, nowMs];
    return {
        allowed: true,
        remaining: maxRequests - activeTimestampsMs.length,
        retryAfterSeconds: 0,
        activeTimestampsMs,
    };
}
//# sourceMappingURL=security.helpers.js.map