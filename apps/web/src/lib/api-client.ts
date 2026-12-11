import type { ApiError } from "@kalastock/contracts";

export interface TenantSelector {
  readonly organizationId: string;
  readonly outletId: string;
}

const TENANT_STORAGE_KEY = "kalastock_active_tenant";

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/**
 * Stores ONLY the non-secret active org/outlet selector (NEVER auth tokens — sessions live in HttpOnly cookies!).
 */
export function getSavedTenantSelector(): TenantSelector | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TENANT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TenantSelector>;
    if (parsed.organizationId && parsed.outletId) {
      return { organizationId: parsed.organizationId, outletId: parsed.outletId };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTenantSelector(selector: TenantSelector): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(TENANT_STORAGE_KEY, JSON.stringify(selector));
}

export function clearTenantSelector(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TENANT_STORAGE_KEY);
}

export function createIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export interface ApiFetchOptions {
  readonly method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  readonly body?: unknown;
  readonly tenant?: TenantSelector | null;
  readonly idempotencyKey?: string;
}

/**
 * Same-origin API client targeting `/api/v1/*` (proxied to NestJS API via next.config.ts).
 * Always sends HttpOnly session cookies via `credentials: "include"` and never stores tokens in localStorage.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const tenant = options.tenant !== undefined ? options.tenant : getSavedTenantSelector();
  if (tenant) {
    headers["x-organization-id"] = tenant.organizationId;
    headers["x-outlet-id"] = tenant.outletId;
  }

  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  const response = await fetch(`/api/v1${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (!response.ok) {
    let errBody: Partial<ApiError> | null = null;
    try {
      errBody = (await response.json()) as Partial<ApiError>;
    } catch {
      errBody = null;
    }

    if (
      response.status === 401 &&
      !path.startsWith("/auth/") &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login")
    ) {
      clearTenantSelector();
      const currentPath = `${window.location.pathname}${window.location.search}`;
      const params = new URLSearchParams({
        next: currentPath,
        reason: "session_expired",
      });
      window.location.replace(`/login?${params.toString()}`);
    }

    if (!errBody && response.status >= 500) {
      throw new ApiClientError(
        response.status,
        "SERVICE_UNAVAILABLE",
        "Layanan sedang mengalami kendala koneksi. Silakan coba lagi beberapa saat.",
      );
    }

    throw new ApiClientError(
      response.status,
      errBody?.code ?? "INTERNAL_ERROR",
      errBody?.message ?? `Permintaan gagal dengan status ${response.status}.`,
      errBody?.requestId,
      errBody?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
