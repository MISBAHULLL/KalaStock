"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const security_helpers_1 = require("../src/common/http/security.helpers");
const security_middleware_1 = require("../src/common/http/security.middleware");
describe("KS-022 Security Hardening (T39: CSRF Origin Check, Security Headers & Brute-Force Rate Limit)", () => {
    it("validates allowed CSRF origins and rejects cross-site origins", () => {
        const allowed = (0, security_helpers_1.parseAllowedOrigins)("https://app.kalastock.id, http://localhost:3000/");
        expect(allowed).toEqual(["https://app.kalastock.id", "http://localhost:3000"]);
        expect((0, security_helpers_1.isAllowedCsrfOrigin)(undefined, allowed)).toBe(true);
        expect((0, security_helpers_1.isAllowedCsrfOrigin)("http://localhost:3000", allowed)).toBe(true);
        expect((0, security_helpers_1.isAllowedCsrfOrigin)("https://app.kalastock.id/", allowed)).toBe(true);
        expect((0, security_helpers_1.isAllowedCsrfOrigin)("https://evil-attacker.test", allowed)).toBe(false);
    });
    it("enforces sliding-window brute-force rate limit and recovers once window expires", () => {
        let timestamps = [];
        const windowMs = 60_000;
        const max = 3;
        // 3 requests at t=1000, 2000, 3000 -> all allowed
        for (let i = 1; i <= 3; i += 1) {
            const res = (0, security_helpers_1.evaluateSlidingWindowRateLimit)(timestamps, i * 1_000, windowMs, max);
            expect(res.allowed).toBe(true);
            expect(res.remaining).toBe(max - i);
            timestamps = res.activeTimestampsMs;
        }
        // 4th request at t=10_000 -> blocked with Retry-After = ceil((1000 + 60000 - 10000)/1000) = 51s
        const blocked = (0, security_helpers_1.evaluateSlidingWindowRateLimit)(timestamps, 10_000, windowMs, max);
        expect(blocked.allowed).toBe(false);
        expect(blocked.remaining).toBe(0);
        expect(blocked.retryAfterSeconds).toBe(51);
        // At t=61_001 -> oldest (1_000) expired -> allowed again!
        const recovered = (0, security_helpers_1.evaluateSlidingWindowRateLimit)(blocked.activeTimestampsMs, 61_001, windowMs, max);
        expect(recovered.allowed).toBe(true);
        expect(recovered.activeTimestampsMs).toHaveLength(3);
    });
    it("middleware attaches strict security headers, blocks cross-origin POST (403), and returns 429 on auth brute-force", () => {
        const middleware = new security_middleware_1.SecurityHardeningMiddleware();
        const makeRes = () => {
            const headers = {};
            let statusCode = 200;
            let body = null;
            return {
                headers,
                getStatus: () => statusCode,
                getBody: () => body,
                setHeader: (k, v) => {
                    headers[k] = v;
                },
                status: (code) => {
                    statusCode = code;
                    return {
                        json: (payload) => {
                            body = payload;
                        },
                    };
                },
            };
        };
        // 1. Cross-site POST rejected 403
        const evilRes = makeRes();
        let nextCalled = false;
        const evilReq = {
            method: "POST",
            originalUrl: "/api/v1/sales-orders",
            headers: { origin: "https://evil.test" },
            requestId: "req-csrf-1",
        };
        middleware.use(evilReq, evilRes, () => {
            nextCalled = true;
        });
        expect(nextCalled).toBe(false);
        expect(evilRes.getStatus()).toBe(403);
        expect(evilRes.headers["X-Content-Type-Options"]).toBe("nosniff");
        expect(evilRes.headers["X-Frame-Options"]).toBe("DENY");
        // 2. Auth login brute-force triggers 429 on 11th request
        let lastStatus = 200;
        let lastRetryAfter;
        for (let i = 0; i < 11; i += 1) {
            const res = makeRes();
            let passed = false;
            middleware.use({
                method: "POST",
                originalUrl: "/api/v1/auth/login",
                headers: { origin: "http://localhost:3000" },
                ip: "10.0.0.42",
                requestId: `req-login-${i}`,
            }, res, () => {
                passed = true;
            });
            lastStatus = passed ? 200 : res.getStatus();
            lastRetryAfter = res.headers["Retry-After"];
        }
        expect(lastStatus).toBe(429);
        expect(Number(lastRetryAfter)).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=ks022-security.unit.spec.js.map