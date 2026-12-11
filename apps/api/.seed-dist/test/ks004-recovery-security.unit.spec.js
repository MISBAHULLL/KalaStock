"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const rate_limiter_1 = require("../src/common/http/rate-limiter");
const auth_crypto_1 = require("../src/modules/auth/auth-crypto");
const auth_controller_1 = require("../src/modules/auth/auth.controller");
const auth_service_1 = require("../src/modules/auth/auth.service");
describe("KS-004 Unit 4: Password Recovery & Brute-Force Rate Limiting (T39)", () => {
    it("T39: SlidingWindowRateLimiter enforces maxAttempts, computes retryAfterSeconds, and recovers after window", () => {
        const limiter = new rate_limiter_1.SlidingWindowRateLimiter(3, 60_000);
        const t0 = 1_700_000_000_000;
        expect(limiter.checkAndConsume("ip1:a@b.com", t0)).toEqual({
            allowed: true,
            remaining: 2,
            retryAfterSeconds: 0,
        });
        expect(limiter.checkAndConsume("ip1:a@b.com", t0 + 1_000)).toEqual({
            allowed: true,
            remaining: 1,
            retryAfterSeconds: 0,
        });
        expect(limiter.checkAndConsume("ip1:a@b.com", t0 + 2_000)).toEqual({
            allowed: true,
            remaining: 0,
            retryAfterSeconds: 0,
        });
        // 4th attempt within 60s window must be blocked
        const blocked = limiter.checkAndConsume("ip1:a@b.com", t0 + 10_000);
        expect(blocked.allowed).toBe(false);
        expect(blocked.remaining).toBe(0);
        expect(blocked.retryAfterSeconds).toBe(50);
        // Separate key is unaffected
        expect(limiter.checkAndConsume("ip2:other@b.com", t0 + 10_000).allowed).toBe(true);
        // After t0 + 60_000 passes, oldest attempt expires and slot reopens
        expect(limiter.checkAndConsume("ip1:a@b.com", t0 + 60_001)).toEqual({
            allowed: true,
            remaining: 0,
            retryAfterSeconds: 0,
        });
    });
    it("requestPasswordRecovery returns generic acknowledgement and stores only hashed token", async () => {
        const savedTokenHashes = [];
        const sentEmails = [];
        const prismaStub = {
            user: {
                findFirst: async (args) => args.where.email === "owner@kalastock.id"
                    ? { id: 7n, email: "owner@kalastock.id" }
                    : null,
            },
            passwordResetToken: {
                create: async (args) => {
                    savedTokenHashes.push(args.data.tokenHash);
                    return args.data;
                },
            },
        };
        const mailerStub = {
            sendPasswordResetEmail: async (email, token) => {
                sentEmails.push({ email, token });
            },
        };
        const service = new auth_service_1.AuthService(prismaStub, mailerStub);
        const unknownRes = await service.requestPasswordRecovery({ email: "ghost@kalastock.id" });
        expect(unknownRes.message).toBe(auth_service_1.GENERIC_RECOVERY_MESSAGE);
        expect(savedTokenHashes).toHaveLength(0);
        const knownRes = await service.requestPasswordRecovery({ email: "owner@kalastock.id" });
        expect(knownRes.message).toBe(auth_service_1.GENERIC_RECOVERY_MESSAGE);
        expect(sentEmails).toHaveLength(1);
        expect(savedTokenHashes).toEqual([(0, auth_crypto_1.hashToken)(sentEmails[0].token)]);
    });
    it("resetPassword consumes single-use token, updates password hash, revokes all sessions, and blocks reuse", async () => {
        const rawToken = "valid-reset-token-1234567890";
        const tokenHash = (0, auth_crypto_1.hashToken)(rawToken);
        let tokenUsedAt = null;
        let updatedPasswordHash = "";
        let revokedSessionsForUser = null;
        const txStub = {
            passwordResetToken: {
                updateMany: async () => {
                    if (tokenUsedAt !== null)
                        return { count: 0 };
                    tokenUsedAt = new Date();
                    return { count: 1 };
                },
            },
            user: {
                update: async (args) => {
                    updatedPasswordHash = args.data.passwordHash;
                    return args.data;
                },
            },
            session: {
                updateMany: async (args) => {
                    revokedSessionsForUser = args.where.userId;
                    return { count: 2 };
                },
            },
        };
        const prismaStub = {
            passwordResetToken: {
                findUnique: async (args) => args.where.tokenHash === tokenHash
                    ? {
                        id: 99n,
                        userId: 7n,
                        expiresAt: new Date(Date.now() + 60_000),
                        usedAt: tokenUsedAt,
                    }
                    : null,
            },
            $transaction: async (fn) => fn(txStub),
        };
        const service = new auth_service_1.AuthService(prismaStub);
        await expect(service.resetPassword({ token: rawToken, password: "NewStrongPassword99!" })).resolves.toEqual({ ok: true });
        expect(revokedSessionsForUser).toBe(7n);
        await expect((0, auth_crypto_1.verifyPassword)("NewStrongPassword99!", updatedPasswordHash)).resolves.toBe(true);
        // Reusing the same token must fail with 422 VALIDATION_ERROR
        await expect(service.resetPassword({ token: rawToken, password: "AnotherPassword99!" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 422 });
    });
    it("T39: AuthController.login throws 429 RATE_LIMITED after exceeding 5 attempts in window", async () => {
        const authServiceStub = {
            login: async () => {
                throw new Error("Invalid credentials");
            },
        };
        const controller = new auth_controller_1.AuthController(authServiceStub);
        const resStub = {
            setHeader: () => undefined,
            status: () => ({ json: () => undefined }),
        };
        for (let i = 0; i < 5; i += 1) {
            await expect(controller.login({ email: "victim@kalastock.id", password: "wrong" }, { headers: { "x-forwarded-for": "10.0.0.1" } }, resStub)).rejects.toThrow("Invalid credentials");
        }
        // 6th attempt must be rejected by rate limiter BEFORE calling AuthService.login
        await expect(controller.login({ email: "victim@kalastock.id", password: "wrong" }, { headers: { "x-forwarded-for": "10.0.0.1" } }, resStub)).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.RATE_LIMITED, statusCode: 429 });
    });
});
//# sourceMappingURL=ks004-recovery-security.unit.spec.js.map