import { ERROR_CODES } from "@kalastock/contracts";
import { DomainException } from "../src/common/errors/domain.exception";
import {
  buildClearSessionCookieHeader,
  buildSetSessionCookieHeader,
  parseSessionCookie,
} from "../src/modules/auth/auth-cookie";
import { hashPassword, hashToken } from "../src/modules/auth/auth-crypto";
import { isSessionValid, validateCsrfOrigin } from "../src/modules/auth/auth-security";
import { AuthService } from "../src/modules/auth/auth.service";
import type { PrismaService } from "../src/database/prisma.service";

describe("KS-004 Unit 2: Session Cookie, CSRF Origin, Session Validity & AuthService", () => {
  it("builds hardened HttpOnly SameSite=Lax cookies and parses ks_session safely", () => {
    const devCookie = buildSetSessionCookieHeader("raw-token-123", { isProduction: false });
    expect(devCookie).toContain("ks_session=raw-token-123");
    expect(devCookie).toContain("HttpOnly");
    expect(devCookie).toContain("SameSite=Lax");
    expect(devCookie).not.toContain("Secure");

    const prodCookie = buildSetSessionCookieHeader("raw-token-123", { isProduction: true });
    expect(prodCookie).toContain("Secure");

    const clearCookie = buildClearSessionCookieHeader(true);
    expect(clearCookie).toContain("Max-Age=0");

    expect(parseSessionCookie("theme=light; ks_session=abc=123; other=x")).toBe("abc=123");
    expect(parseSessionCookie("theme=light")).toBeNull();
    expect(parseSessionCookie(undefined)).toBeNull();
  });

  it("validates CSRF Origin strictly and blocks missing, null, malformed, or spoofed origins", () => {
    const allowed = ["http://localhost:3000", "https://app.kalastock.id"];

    expect(validateCsrfOrigin("http://localhost:3000", allowed)).toBe(true);
    expect(validateCsrfOrigin("https://app.kalastock.id", allowed)).toBe(true);

    // Negative & spoofing cases
    expect(validateCsrfOrigin(undefined, allowed)).toBe(false);
    expect(validateCsrfOrigin("", allowed)).toBe(false);
    expect(validateCsrfOrigin("null", allowed)).toBe(false);
    expect(validateCsrfOrigin("not-a-url", allowed)).toBe(false);
    expect(validateCsrfOrigin("http://localhost:3000.evil.com", allowed)).toBe(false);
    expect(validateCsrfOrigin("https://evil.com", allowed)).toBe(false);
    expect(validateCsrfOrigin("javascript://localhost:3000", allowed)).toBe(false);
  });

  it("checks session validity against null, revokedAt, and expiresAt boundary", () => {
    const now = new Date("2026-12-05T10:00:00.000Z");

    expect(isSessionValid(null, now)).toBe(false);
    expect(
      isSessionValid({ expiresAt: new Date("2026-12-06T10:00:00.000Z"), revokedAt: null }, now),
    ).toBe(true);
    expect(
      isSessionValid(
        {
          expiresAt: new Date("2026-12-06T10:00:00.000Z"),
          revokedAt: new Date("2026-12-05T09:00:00.000Z"),
        },
        now,
      ),
    ).toBe(false);
    // Exact expiry boundary must be rejected (expiresAt <= now)
    expect(
      isSessionValid({ expiresAt: new Date("2026-12-05T10:00:00.000Z"), revokedAt: null }, now),
    ).toBe(false);
    expect(
      isSessionValid({ expiresAt: new Date("2026-12-05T09:59:59.000Z"), revokedAt: null }, now),
    ).toBe(false);
  });

  it("AuthService.login rotates previous session atomically and rejects wrong password with 401", async () => {
    const storedHash = await hashPassword("KopiSusu2026!");
    const revokedHashes: string[] = [];
    const createdHashes: string[] = [];

    const txStub = {
      session: {
        updateMany: async (args: { where: { tokenHash: string } }) => {
          revokedHashes.push(args.where.tokenHash);
          return { count: 1 };
        },
        create: async (args: { data: { tokenHash: string } }) => {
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
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const service = new AuthService(prismaStub);
    const result = await service.login(
      { email: "owner@kalastock.id", password: "KopiSusu2026!" },
      "old-raw-token",
    );

    expect(result.user.id).toBe("42");
    expect(revokedHashes).toEqual([hashToken("old-raw-token")]);
    expect(createdHashes).toEqual([hashToken(result.rawSessionToken)]);
    expect(result.rawSessionToken).not.toBe("old-raw-token");

    await expect(
      service.login({ email: "owner@kalastock.id", password: "WrongPassword!" }),
    ).rejects.toMatchObject({
      code: ERROR_CODES.UNAUTHENTICATED,
      statusCode: 401,
    } satisfies Partial<DomainException>);
  });
});
