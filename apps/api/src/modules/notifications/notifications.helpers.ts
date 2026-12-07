export interface RetryBackoffDecision {
  readonly nextStatus: "PENDING" | "DEAD_LETTER";
  readonly nextAttemptAt: Date | null;
  readonly delayMs: number;
}

export const DEFAULT_JOB_BASE_DELAY_MS = 30_000; // 30 seconds
export const MAX_JOB_BACKOFF_DELAY_MS = 30 * 60_000; // 30 minutes
export const DEFAULT_MAX_JOB_ATTEMPTS = 3;

/**
 * Derives the canonical outlet business date (`YYYY-MM-DD`) in the outlet's IANA timezone
 * (FR-NOTIF-001, T41). E.g. `2026-12-07T18:00:00Z` in `Asia/Jakarta` (+07:00) -> `"2026-12-08"`.
 */
export function computeOutletBusinessDate(now: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

/**
 * Strips Telegram bot tokens and Bearer/secret patterns so credentials NEVER appear in DB errors or logs (T42).
 */
export function redactSensitiveError(raw: string): string {
  return raw
    .replace(/bot\d+:[A-Za-z0-9_-]{10,}/gi, "bot[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .slice(0, 500);
}

export function computeRetryBackoffDecision(
  attemptCount: number,
  maxAttempts: number,
  now: Date,
  baseDelayMs: number = DEFAULT_JOB_BASE_DELAY_MS,
): RetryBackoffDecision {
  if (attemptCount >= maxAttempts) {
    return {
      nextStatus: "DEAD_LETTER",
      nextAttemptAt: null,
      delayMs: 0,
    };
  }

  const exponent = Math.max(0, attemptCount - 1);
  const rawDelay = baseDelayMs * 2 ** exponent;
  const delayMs = Math.min(MAX_JOB_BACKOFF_DELAY_MS, rawDelay);
  const nextAttemptAt = new Date(now.getTime() + delayMs);

  return {
    nextStatus: "PENDING",
    nextAttemptAt,
    delayMs,
  };
}
