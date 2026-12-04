export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

/**
 * In-memory sliding-window rate limiter for brute-force protection on
 * /auth/login and /auth/recovery (SDD §4, T39).
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    public readonly maxAttempts: number,
    public readonly windowMs: number,
  ) {}


  checkAndConsume(key: string, nowMs: number = Date.now()): RateLimitResult {
  const cutoff = nowMs - this.windowMs;
  const existing = this.buckets.get(key) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= this.maxAttempts) {
    this.buckets.set(key, recent);
    const oldestTs = recent[0] ?? nowMs;
    const remainingMs = oldestTs + this.windowMs - nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  recent.push(nowMs);
  this.buckets.set(key, recent);

  return {
    allowed: true,
    remaining: this.maxAttempts - recent.length,
    retryAfterSeconds: 0,
  };
}
  /**
   * Exposed for unit testing/cleanup without leaking internal Map reference.
   */
  clear(): void {
    this.buckets.clear();
  }
}
