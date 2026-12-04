import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ERROR_CODES } from "@kalastock/contracts";
import { PrismaService } from "../../database/prisma.service";
import { parseSessionCookie } from "../../modules/auth/auth-cookie";
import { hashToken } from "../../modules/auth/auth-crypto";
import { isSessionValid } from "../../modules/auth/auth-security";
import { DomainException } from "../errors/domain.exception";
import type { AuthenticatedRequest } from "./tenant-context.types";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawCookieHeader = req.headers["cookie"];
    const cookieHeader = Array.isArray(rawCookieHeader) ? rawCookieHeader[0] : rawCookieHeader;
    const rawToken = parseSessionCookie(cookieHeader);

    if (!rawToken) {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Sesi login tidak ditemukan.");
    }

    const tokenHash = hashToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, email: true, status: true },
        },
      },
    });

    if (!session || !isSessionValid(session) || session.user.status !== "ACTIVE") {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Sesi login tidak valid atau kedaluwarsa.");
    }

    req.authUser = {
      userId: session.user.id,
      email: session.user.email,
      sessionId: session.id,
    };

    return true;
  }
}
