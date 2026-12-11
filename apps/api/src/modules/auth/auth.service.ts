import { Inject, Injectable, Optional } from "@nestjs/common";
import {
  ERROR_CODES,
  type AuthUser,
  type LoginRequest,
  type RecoveryRequest,
  type RegisterRequest,
  type ResetPasswordRequest,
} from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { SESSION_TTL_MS } from "./auth-cookie";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "./auth-crypto";
import {
  RECOVERY_MAILER_TOKEN,
  type RecoveryMailerPort,
} from "./recovery-mailer.port";

export const RECOVERY_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 menit
export const GENERIC_RECOVERY_MESSAGE =
  "Jika email terdaftar, tautan pemulihan password telah dikirim.";

const PROTECTED_DEMO_DOMAIN = "@kopikala.demo";

function isProtectedDemoEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(PROTECTED_DEMO_DOMAIN);
}

export interface AuthSessionResult {
  readonly user: AuthUser;
  readonly rawSessionToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject(RECOVERY_MAILER_TOKEN)
    private readonly recoveryMailer?: RecoveryMailerPort,
  ) {}

  async register(input: RegisterRequest, now: Date = new Date()): Promise<AuthSessionResult> {
    const existing = await this.prisma.user.findFirst({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Email sudah terdaftar.",
        { field: "email" },
        409,
      );
    }

    const passwordHash = await hashPassword(input.password);
    const rawSessionToken = generateOpaqueToken();
    const tokenHash = hashToken(rawSessionToken);
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          status: "ACTIVE",
        },
      });

      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      return user;
    });

    return {
      user: {
        id: createdUser.id.toString(),
        email: createdUser.email,
        status: createdUser.status,
        createdAt: createdUser.createdAt.toISOString(),
      },
      rawSessionToken,
    };
  }

  async login(
    input: LoginRequest,
    previousRawToken?: string | null,
    now: Date = new Date(),
  ): Promise<AuthSessionResult> {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email },
    });

    if (!user || user.status !== "ACTIVE") {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Email atau password salah.");
    }

    const passwordMatched = await verifyPassword(input.password, user.passwordHash);
    if (!passwordMatched) {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Email atau password salah.");
    }

    const rawSessionToken = generateOpaqueToken();
    const newTokenHash = hashToken(rawSessionToken);
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    const previousTokenHash = previousRawToken ? hashToken(previousRawToken) : null;

    // Session rotation: revoke old cookie session (if present) and issue fresh session atomically.
    await this.prisma.$transaction(async (tx) => {
      if (previousTokenHash) {
        await tx.session.updateMany({
          where: { tokenHash: previousTokenHash, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash: newTokenHash,
          expiresAt,
        },
      });
    });

    return {
      user: {
        id: user.id.toString(),
        email: user.email,
        status: user.status,
        createdAt: user.createdAt.toISOString(),
      },
      rawSessionToken,
    };
  }

  async logout(rawToken: string | null, now: Date = new Date()): Promise<void> {
    if (!rawToken) {
      return;
    }

    const tokenHash = hashToken(rawToken);
    await this.prisma.session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async requestPasswordRecovery(
    input: RecoveryRequest,
    now: Date = new Date(),
  ): Promise<{ readonly message: string }> {
    if (isProtectedDemoEmail(input.email)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Akun demo bersama tidak dapat melakukan reset kata sandi. Fitur ini khusus untuk akun outlet yang terdaftar.",
      );
    }

    const user = await this.prisma.user.findFirst({
      where: { email: input.email, status: "ACTIVE" },
      select: { id: true, email: true },
    });

    if (user) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(now.getTime() + RECOVERY_TOKEN_TTL_MS);

      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      if (this.recoveryMailer) {
        await this.recoveryMailer.sendPasswordResetEmail(user.email, rawToken);
      }
    }

    // Always return generic acknowledgement to prevent account enumeration (SDD §18).
    return { message: GENERIC_RECOVERY_MESSAGE };
  }

  async resetPassword(
    input: ResetPasswordRequest,
    now: Date = new Date(),
  ): Promise<{ readonly ok: true }> {
    const tokenHash = hashToken(input.token);
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: { select: { email: true } },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt.getTime() <= now.getTime()
    ) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Token pemulihan tidak valid atau sudah kedaluwarsa.",
      );
    }

    if (isProtectedDemoEmail(resetRecord.user.email)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Kata sandi akun demo bersama dikunci dan tidak dapat diubah.",
      );
    }

    const newPasswordHash = await hashPassword(input.password);

    await this.prisma.$transaction(async (tx) => {
      // Single-use race protection: only succeed if token is still unused.
      const consumed = await tx.passwordResetToken.updateMany({
        where: { id: resetRecord.id, usedAt: null },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Token pemulihan sudah digunakan.",
        );
      }

      await tx.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newPasswordHash },
      });

      // Revoke all active sessions on password reset (SDD §4).
      await tx.session.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return { ok: true };
  }
}
