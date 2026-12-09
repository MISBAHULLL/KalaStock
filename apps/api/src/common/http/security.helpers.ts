export interface RateLimitEvaluation {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
  readonly activeTimestampsMs: readonly number[];
}

export const DEFAULT_ALLOWED_ORIGINS: readonly string[] = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];

/**
 * Parses `ALLOWED_ORIGINS` comma-separated environment variable into normalized origins.
 */
export function parseAllowedOrigins(rawEnv?: string): readonly string[] {
  if (!rawEnv || rawEnv.trim().length === 0) {
    return DEFAULT_ALLOWED_ORIGINS;
  }
  return rawEnv
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => o.length > 0);
}

/**
 * Validates the browser `Origin` header on state-changing HTTP methods (T39 CSRF protection).
 * Non-browser/server-to-server calls without an `Origin` header are allowed (session cookie + SameSite=Lax still applies).
 */
export function isAllowedCsrfOrigin(
  originHeader: string | undefined,
  allowedOrigins: readonly string[],
): boolean {
  if (!originHeader || originHeader.trim().length === 0) {
    return true;
  }
  const normalized = originHeader.trim().replace(/\/+$/, "");
  return allowedOrigins.includes(normalized);
}

export function evaluateSlidingWindowRateLimit(
  timestampsMs: readonly number[],
  nowMs: number,
  windowMs: number,
  maxRequests: number,
): RateLimitEvaluation {
  const windowStart = nowMs - windowMs;
  const recent = timestampsMs.filter((ts) => ts > windowStart);

  if (recent.length >= maxRequests) {
    const oldest = recent[0]!;
    const waitMs = Math.max(1_000, oldest + windowMs - nowMs);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(waitMs / 1_000),
      activeTimestampsMs: recent,
    };
  }

  const activeTimestampsMs = [...recent, nowMs];
  return {
    allowed: true,
    remaining: maxRequests - activeTimestampsMs.length,
    retryAfterSeconds: 0,
    activeTimestampsMs,
  };
}
