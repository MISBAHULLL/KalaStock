"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityHardeningMiddleware = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const security_helpers_1 = require("./security.helpers");
const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RATE_LIMITED_AUTH_PATHS = [
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/recovery/request",
];
const AUTH_RATE_LIMIT_WINDOW_MS = 60_000;
const AUTH_RATE_LIMIT_MAX_REQUESTS = 10;
function readHeader(headers, name) {
    const val = headers[name];
    return Array.isArray(val) ? val[0] : val;
}
/**
 * Defense-in-depth HTTP security middleware (SDD §4, T39):
 * 1. Applies strict security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `no-store`).
 * 2. Enforces `Origin` CSRF validation on state-changing requests.
 * 3. Enforces sliding-window brute-force rate limiting on auth login/register/recovery endpoints.
 */
let SecurityHardeningMiddleware = class SecurityHardeningMiddleware {
    buckets = new Map();
    use(req, res, next) {
        // 1. Security Headers (T39)
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
        res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        res.setHeader("Cache-Control", "no-store");
        const method = (req.method ?? "GET").toUpperCase();
        const path = (req.originalUrl ?? req.url ?? "").split("?")[0] ?? "";
        // 2. CSRF Origin Validation on State-Changing Requests (T39)
        if (MUTATION_METHODS.has(method)) {
            const origin = readHeader(req.headers, "origin");
            const allowedOrigins = (0, security_helpers_1.parseAllowedOrigins)(process.env["ALLOWED_ORIGINS"]);
            if (!(0, security_helpers_1.isAllowedCsrfOrigin)(origin, allowedOrigins)) {
                res.status(403).json({
                    code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED,
                    message: "Origin permintaan tidak diizinkan (proteksi CSRF).",
                    requestId: req.requestId ?? "unknown",
                });
                return;
            }
        }
        // 3. Sliding-Window Brute-Force Rate Limit on Sensitive Auth Routes (T39)
        if (method === "POST" && RATE_LIMITED_AUTH_PATHS.some((p) => path.startsWith(p))) {
            const clientKey = `${path}:${req.ip ?? readHeader(req.headers, "x-forwarded-for") ?? "local"}`;
            const nowMs = Date.now();
            const prev = this.buckets.get(clientKey) ?? [];
            const evalResult = (0, security_helpers_1.evaluateSlidingWindowRateLimit)(prev, nowMs, AUTH_RATE_LIMIT_WINDOW_MS, AUTH_RATE_LIMIT_MAX_REQUESTS);
            this.buckets.set(clientKey, evalResult.activeTimestampsMs);
            if (!evalResult.allowed) {
                res.setHeader("Retry-After", String(evalResult.retryAfterSeconds));
                res.status(429).json({
                    code: contracts_1.ERROR_CODES.VALIDATION_ERROR,
                    message: "Terlalu banyak percobaan autentikasi. Coba lagi beberapa saat.",
                    requestId: req.requestId ?? "unknown",
                    details: { retryAfterSeconds: evalResult.retryAfterSeconds },
                });
                return;
            }
        }
        next();
    }
};
exports.SecurityHardeningMiddleware = SecurityHardeningMiddleware;
exports.SecurityHardeningMiddleware = SecurityHardeningMiddleware = __decorate([
    (0, common_1.Injectable)()
], SecurityHardeningMiddleware);
//# sourceMappingURL=security.middleware.js.map