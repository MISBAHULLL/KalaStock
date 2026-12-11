export interface RetryBackoffDecision {
    readonly nextStatus: "PENDING" | "DEAD_LETTER";
    readonly nextAttemptAt: Date | null;
    readonly delayMs: number;
}
export declare const DEFAULT_JOB_BASE_DELAY_MS = 30000;
export declare const MAX_JOB_BACKOFF_DELAY_MS: number;
export declare const DEFAULT_MAX_JOB_ATTEMPTS = 3;
/**
 * Derives the canonical outlet business date (`YYYY-MM-DD`) in the outlet's IANA timezone
 * (FR-NOTIF-001, T41). E.g. `2026-12-07T18:00:00Z` in `Asia/Jakarta` (+07:00) -> `"2026-12-08"`.
 */
export declare function computeOutletBusinessDate(now: Date, timeZone: string): string;
/**
 * Strips Telegram bot tokens and Bearer/secret patterns so credentials NEVER appear in DB errors or logs (T42).
 */
export declare function redactSensitiveError(raw: string): string;
export declare function computeRetryBackoffDecision(attemptCount: number, maxAttempts: number, now: Date, baseDelayMs?: number): RetryBackoffDecision;
//# sourceMappingURL=notifications.helpers.d.ts.map