import { Injectable, type NestMiddleware } from "@nestjs/common";
import { ERROR_CODES } from "@kalastock/contracts";
import type { HttpRequestWithId, HttpResponseLike } from "./request-id.middleware";
import {
  evaluateSlidingWindowRateLimit,
  isAllowedCsrfOrigin,
  parseAllowedOrigins,
} from "./security.helpers";

export interface HttpSecurityRequest extends HttpRequestWithId {
  method?: string;
  originalUrl?: string;
  url?: string;
  ip?: string;
}

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const RATE_LIMITED_AUTH_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/recovery/request",
];

const AUTH_RATE_LIMIT_WINDOW_MS = 60_000;
const AUTH_RATE_LIMIT_MAX_REQUESTS = 10;

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const val = headers[name];
  return Array.isArray(val) ? val[0] : val;
}

/**
 * Defense-in-depth HTTP security middleware (SDD §4, T39):
 * 1. Applies strict security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `no-store`).
 * 2. Enforces `Origin` CSRF validation on state-changing requests.
 * 3. Enforces sliding-window brute-force rate limiting on auth login/register/recovery endpoints.
 */
@Injectable()
export class SecurityHardeningMiddleware implements NestMiddleware {
  private readonly buckets = new Map<string, readonly number[]>();

  use(req: HttpSecurityRequest, res: HttpResponseLike, next: () => void): void {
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
      const allowedOrigins = parseAllowedOrigins(process.env["ALLOWED_ORIGINS"]);
      if (!isAllowedCsrfOrigin(origin, allowedOrigins)) {
        res.status(403).json({
          code: ERROR_CODES.TENANT_ACCESS_DENIED,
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
      const evalResult = evaluateSlidingWindowRateLimit(
        prev,
        nowMs,
        AUTH_RATE_LIMIT_WINDOW_MS,
        AUTH_RATE_LIMIT_MAX_REQUESTS,
      );
      this.buckets.set(clientKey, evalResult.activeTimestampsMs);

      if (!evalResult.allowed) {
        res.setHeader("Retry-After", String(evalResult.retryAfterSeconds));
        res.status(429).json({
          code: ERROR_CODES.VALIDATION_ERROR,
          message: "Terlalu banyak percobaan autentikasi. Coba lagi beberapa saat.",
          requestId: req.requestId ?? "unknown",
          details: { retryAfterSeconds: evalResult.retryAfterSeconds },
        });
        return;
      }
    }

    next();
  }
}
