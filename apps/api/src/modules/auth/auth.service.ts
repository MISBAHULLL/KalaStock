import { Injectable } from "@nestjs/common";
import {
  ERROR_CODES,
  type AuthUser,
  type LoginRequest,
  type RegisterRequest,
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

export interface AuthSessionResult {
  readonly user: AuthUser;
  readonly rawSessionToken: string;
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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
}
