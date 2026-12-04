export const SESSION_COOKIE_NAME = "ks_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export interface SessionCookieOptions {
  readonly isProduction: boolean;
  readonly maxAgeSeconds?: number;
}

/**
 * Builds a hardened Set-Cookie header value for opaque session tokens.
 * Always sets HttpOnly + SameSite=Lax + Path=/; adds Secure in production.
 */
export function buildSetSessionCookieHeader(
  rawToken: string,
  options: SessionCookieOptions,
): string {
  const maxAge = options.maxAgeSeconds ?? SESSION_TTL_SECONDS;
  const directives = [
    `${SESSION_COOKIE_NAME}=${rawToken}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];

  if (options.isProduction) {
    directives.push("Secure");
  }

  return directives.join("; ");
}

/**
 * Builds a Set-Cookie header that immediately expires the session cookie on the browser.
 */
export function buildClearSessionCookieHeader(isProduction: boolean): string {
  return buildSetSessionCookieHeader("", { isProduction, maxAgeSeconds: 0 });
}

/**
 * Extracts `ks_session` token from a raw HTTP Cookie header without external dependencies.
 */
export function parseSessionCookie(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }
    const name = pair.slice(0, eqIndex).trim();
    if (name === SESSION_COOKIE_NAME) {
      const value = pair.slice(eqIndex + 1).trim();
      return value.length > 0 ? value : null;
    }
  }

  return null;
}
