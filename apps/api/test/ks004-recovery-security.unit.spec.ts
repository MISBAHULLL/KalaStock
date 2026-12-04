import { ERROR_CODES } from "@kalastock/contracts";
import { SlidingWindowRateLimiter } from "../src/common/http/rate-limiter";
import type { HttpResponseLike } from "../src/common/http/request-id.middleware";
import type { PrismaService } from "../src/database/prisma.service";
import { hashToken, verifyPassword } from "../src/modules/auth/auth-crypto";
import { AuthController } from "../src/modules/auth/auth.controller";
import { AuthService, GENERIC_RECOVERY_MESSAGE } from "../src/modules/auth/auth.service";

describe("KS-004 Unit 4: Password Recovery & Brute-Force Rate Limiting (T39)", () => {
  it("T39: SlidingWindowRateLimiter enforces maxAttempts, computes retryAfterSeconds, and recovers after window", () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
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
    const savedTokenHashes: string[] = [];
    const sentEmails: Array<{ email: string; token: string }> = [];

    const prismaStub = {
      user: {
        findFirst: async (args: { where: { email: string } }) =>
          args.where.email === "owner@kalastock.id"
            ? { id: 7n, email: "owner@kalastock.id" }
            : null,
      },
      passwordResetToken: {
        create: async (args: { data: { tokenHash: string } }) => {
          savedTokenHashes.push(args.data.tokenHash);
          return args.data;
        },
      },
    } as unknown as PrismaService;

    const mailerStub = {
      sendPasswordResetEmail: async (email: string, token: string) => {
        sentEmails.push({ email, token });
      },
    };

    const service = new AuthService(prismaStub, mailerStub);

    const unknownRes = await service.requestPasswordRecovery({ email: "ghost@kalastock.id" });
    expect(unknownRes.message).toBe(GENERIC_RECOVERY_MESSAGE);
    expect(savedTokenHashes).toHaveLength(0);

    const knownRes = await service.requestPasswordRecovery({ email: "owner@kalastock.id" });
    expect(knownRes.message).toBe(GENERIC_RECOVERY_MESSAGE);
    expect(sentEmails).toHaveLength(1);
    expect(savedTokenHashes).toEqual([hashToken(sentEmails[0]!.token)]);
  });

  it("resetPassword consumes single-use token, updates password hash, revokes all sessions, and blocks reuse", async () => {
    const rawToken = "valid-reset-token-1234567890";
    const tokenHash = hashToken(rawToken);
    let tokenUsedAt: Date | null = null;
    let updatedPasswordHash = "";
    let revokedSessionsForUser: bigint | null = null;

    const txStub = {
      passwordResetToken: {
        updateMany: async () => {
          if (tokenUsedAt !== null) return { count: 0 };
          tokenUsedAt = new Date();
          return { count: 1 };
        },
      },
      user: {
        update: async (args: { data: { passwordHash: string } }) => {
          updatedPasswordHash = args.data.passwordHash;
          return args.data;
        },
      },
      session: {
        updateMany: async (args: { where: { userId: bigint } }) => {
          revokedSessionsForUser = args.where.userId;
          return { count: 2 };
        },
      },
    };

    const prismaStub = {
      passwordResetToken: {
        findUnique: async (args: { where: { tokenHash: string } }) =>
          args.where.tokenHash === tokenHash
            ? {
                id: 99n,
                userId: 7n,
                expiresAt: new Date(Date.now() + 60_000),
                usedAt: tokenUsedAt,
              }
            : null,
      },
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const service = new AuthService(prismaStub);
    await expect(
      service.resetPassword({ token: rawToken, password: "NewStrongPassword99!" }),
    ).resolves.toEqual({ ok: true });

    expect(revokedSessionsForUser).toBe(7n);
    await expect(verifyPassword("NewStrongPassword99!", updatedPasswordHash)).resolves.toBe(true);

    // Reusing the same token must fail with 422 VALIDATION_ERROR
    await expect(
      service.resetPassword({ token: rawToken, password: "AnotherPassword99!" }),
    ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR, statusCode: 422 });
  });

  it("T39: AuthController.login throws 429 RATE_LIMITED after exceeding 5 attempts in window", async () => {
    const authServiceStub = {
      login: async () => {
        throw new Error("Invalid credentials");
      },
    } as unknown as AuthService;

    const controller = new AuthController(authServiceStub);
    const resStub: HttpResponseLike = {
      setHeader: () => undefined,
      status: () => ({ json: () => undefined }),
    };

    for (let i = 0; i < 5; i += 1) {
      await expect(
        controller.login(
          { email: "victim@kalastock.id", password: "wrong" },
          { headers: { "x-forwarded-for": "10.0.0.1" } },
          resStub,
        ),
      ).rejects.toThrow("Invalid credentials");
    }

    // 6th attempt must be rejected by rate limiter BEFORE calling AuthService.login
    await expect(
      controller.login(
        { email: "victim@kalastock.id", password: "wrong" },
        { headers: { "x-forwarded-for": "10.0.0.1" } },
        resStub,
      ),
    ).rejects.toMatchObject({ code: ERROR_CODES.RATE_LIMITED, statusCode: 429 });
  });
});
