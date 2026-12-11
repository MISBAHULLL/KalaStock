"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const auth_cookie_1 = require("../src/modules/auth/auth-cookie");
const auth_crypto_1 = require("../src/modules/auth/auth-crypto");
const auth_security_1 = require("../src/modules/auth/auth-security");
const auth_service_1 = require("../src/modules/auth/auth.service");
describe("KS-004 Unit 2: Session Cookie, CSRF Origin, Session Validity & AuthService", () => {
    it("builds hardened HttpOnly SameSite=Lax cookies and parses ks_session safely", () => {
        const devCookie = (0, auth_cookie_1.buildSetSessionCookieHeader)("raw-token-123", { isProduction: false });
        expect(devCookie).toContain("ks_session=raw-token-123");
        expect(devCookie).toContain("HttpOnly");
        expect(devCookie).toContain("SameSite=Lax");
        expect(devCookie).not.toContain("Secure");
        const prodCookie = (0, auth_cookie_1.buildSetSessionCookieHeader)("raw-token-123", { isProduction: true });
        expect(prodCookie).toContain("Secure");
        const clearCookie = (0, auth_cookie_1.buildClearSessionCookieHeader)(true);
        expect(clearCookie).toContain("Max-Age=0");
        expect((0, auth_cookie_1.parseSessionCookie)("theme=light; ks_session=abc=123; other=x")).toBe("abc=123");
        expect((0, auth_cookie_1.parseSessionCookie)("theme=light")).toBeNull();
        expect((0, auth_cookie_1.parseSessionCookie)(undefined)).toBeNull();
    });
    it("validates CSRF Origin strictly and blocks missing, null, malformed, or spoofed origins", () => {
        const allowed = ["http://localhost:3000", "https://app.kalastock.id"];
        expect((0, auth_security_1.validateCsrfOrigin)("http://localhost:3000", allowed)).toBe(true);
        expect((0, auth_security_1.validateCsrfOrigin)("https://app.kalastock.id", allowed)).toBe(true);
        // Negative & spoofing cases
        expect((0, auth_security_1.validateCsrfOrigin)(undefined, allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("", allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("null", allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("not-a-url", allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("http://localhost:3000.evil.com", allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("https://evil.com", allowed)).toBe(false);
        expect((0, auth_security_1.validateCsrfOrigin)("javascript://localhost:3000", allowed)).toBe(false);
    });
    it("checks session validity against null, revokedAt, and expiresAt boundary", () => {
        const now = new Date("2026-12-05T10:00:00.000Z");
        expect((0, auth_security_1.isSessionValid)(null, now)).toBe(false);
        expect((0, auth_security_1.isSessionValid)({ expiresAt: new Date("2026-12-06T10:00:00.000Z"), revokedAt: null }, now)).toBe(true);
        expect((0, auth_security_1.isSessionValid)({
            expiresAt: new Date("2026-12-06T10:00:00.000Z"),
            revokedAt: new Date("2026-12-05T09:00:00.000Z"),
        }, now)).toBe(false);
        // Exact expiry boundary must be rejected (expiresAt <= now)
        expect((0, auth_security_1.isSessionValid)({ expiresAt: new Date("2026-12-05T10:00:00.000Z"), revokedAt: null }, now)).toBe(false);
        expect((0, auth_security_1.isSessionValid)({ expiresAt: new Date("2026-12-05T09:59:59.000Z"), revokedAt: null }, now)).toBe(false);
    });
    it("AuthService.login rotates previous session atomically and rejects wrong password with 401", async () => {
        const storedHash = await (0, auth_crypto_1.hashPassword)("KopiSusu2026!");
        const revokedHashes = [];
        const createdHashes = [];
        const txStub = {
            session: {
                updateMany: async (args) => {
                    revokedHashes.push(args.where.tokenHash);
                    return { count: 1 };
                },
                create: async (args) => {
                    createdHashes.push(args.data.tokenHash);
                    return args.data;
                },
            },
        };
        const prismaStub = {
            user: {
                findFirst: async () => ({
                    id: 42n,
                    email: "owner@kalastock.id",
                    passwordHash: storedHash,
                    status: "ACTIVE",
                    createdAt: new Date("2026-12-01T00:00:00.000Z"),
                }),
            },
            $transaction: async (fn) => fn(txStub),
        };
        const service = new auth_service_1.AuthService(prismaStub);
        const result = await service.login({ email: "owner@kalastock.id", password: "KopiSusu2026!" }, "old-raw-token");
        expect(result.user.id).toBe("42");
        expect(revokedHashes).toEqual([(0, auth_crypto_1.hashToken)("old-raw-token")]);
        expect(createdHashes).toEqual([(0, auth_crypto_1.hashToken)(result.rawSessionToken)]);
        expect(result.rawSessionToken).not.toBe("old-raw-token");
        await expect(service.login({ email: "owner@kalastock.id", password: "WrongPassword!" })).rejects.toMatchObject({
            code: contracts_1.ERROR_CODES.UNAUTHENTICATED,
            statusCode: 401,
        });
    });
});
//# sourceMappingURL=ks004-auth-session.unit.spec.js.map