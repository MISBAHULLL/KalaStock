import { Body, Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import {
  ERROR_CODES,
  loginRequestSchema,
  recoveryRequestSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
  type LoginRequest,
  type RecoveryRequest,
  type RegisterRequest,
  type ResetPasswordRequest,
} from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";
import { SlidingWindowRateLimiter } from "../../common/http/rate-limiter";
import type {
  HttpRequestWithId,
  HttpResponseLike,
} from "../../common/http/request-id.middleware";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import {
  buildClearSessionCookieHeader,
  buildSetSessionCookieHeader,
  parseSessionCookie,
} from "./auth-cookie";
import { validateCsrfOrigin } from "./auth-security";
import { AuthService } from "./auth.service";

function readSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

@Controller("auth")
export class AuthController {
  private readonly loginLimiter = new SlidingWindowRateLimiter(5, 60_000);
  private readonly recoveryLimiter = new SlidingWindowRateLimiter(3, 60_000);

  constructor(private readonly authService: AuthService) {}

  private isProduction(): boolean {
    return process.env["NODE_ENV"] === "production";
  }

  private getAllowedOrigins(): readonly string[] {
    const configured = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";
    return configured
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }

  private enforceRateLimit(limiter: SlidingWindowRateLimiter, key: string): void {
    const status = limiter.checkAndConsume(key);
    if (!status.allowed) {
      throw new DomainException(
        ERROR_CODES.RATE_LIMITED,
        "Terlalu banyak percobaan. Coba lagi beberapa saat.",
        { retryAfterSeconds: status.retryAfterSeconds },
      );
    }
  }

  @Post("register")
  @HttpCode(201)
  async register(
    @Body(new ZodValidationPipe(registerRequestSchema)) body: RegisterRequest,
    @Res({ passthrough: true }) res: HttpResponseLike,
  ) {
    const result = await this.authService.register(body);
    res.setHeader(
      "Set-Cookie",
      buildSetSessionCookieHeader(result.rawSessionToken, {
        isProduction: this.isProduction(),
      }),
    );
    return { user: result.user };
  }

  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
    @Req() req: HttpRequestWithId,
    @Res({ passthrough: true }) res: HttpResponseLike,
  ) {
    const clientIp = readSingleHeader(req.headers, "x-forwarded-for") ?? "local";
    this.enforceRateLimit(this.loginLimiter, `login:${clientIp}:${body.email}`);

    const previousRawToken = parseSessionCookie(readSingleHeader(req.headers, "cookie"));
    const result = await this.authService.login(body, previousRawToken);
    res.setHeader(
      "Set-Cookie",
      buildSetSessionCookieHeader(result.rawSessionToken, {
        isProduction: this.isProduction(),
      }),
    );
    return { user: result.user };
  }

  @Post("logout")
  @HttpCode(200)
  async logout(
    @Req() req: HttpRequestWithId,
    @Res({ passthrough: true }) res: HttpResponseLike,
  ) {
    const originHeader = readSingleHeader(req.headers, "origin");
    if (!validateCsrfOrigin(originHeader, this.getAllowedOrigins())) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Origin permintaan tidak diizinkan.",
      );
    }

    const rawToken = parseSessionCookie(readSingleHeader(req.headers, "cookie"));
    await this.authService.logout(rawToken);
    res.setHeader("Set-Cookie", buildClearSessionCookieHeader(this.isProduction()));
    return { ok: true };
  }

  @Post("recovery")
  @HttpCode(200)
  async recovery(
    @Body(new ZodValidationPipe(recoveryRequestSchema)) body: RecoveryRequest,
    @Req() req: HttpRequestWithId,
  ) {
    const clientIp = readSingleHeader(req.headers, "x-forwarded-for") ?? "local";
    this.enforceRateLimit(this.recoveryLimiter, `recovery:${clientIp}:${body.email}`);

    return this.authService.requestPasswordRecovery(body);
  }

  @Post("reset")
  @HttpCode(200)
  async reset(
    @Body(new ZodValidationPipe(resetPasswordRequestSchema)) body: ResetPasswordRequest,
  ) {
    return this.authService.resetPassword(body);
  }
}
