export declare const SESSION_COOKIE_NAME = "ks_session";
export declare const SESSION_TTL_SECONDS: number;
export declare const SESSION_TTL_MS: number;
export interface SessionCookieOptions {
    readonly isProduction: boolean;
    readonly maxAgeSeconds?: number;
}
/**
 * Builds a hardened Set-Cookie header value for opaque session tokens.
 * Always sets HttpOnly + SameSite=Lax + Path=/; adds Secure in production.
 */
export declare function buildSetSessionCookieHeader(rawToken: string, options: SessionCookieOptions): string;
/**
 * Builds a Set-Cookie header that immediately expires the session cookie on the browser.
 */
export declare function buildClearSessionCookieHeader(isProduction: boolean): string;
/**
 * Extracts `ks_session` token from a raw HTTP Cookie header without external dependencies.
 */
export declare function parseSessionCookie(cookieHeader: string | undefined): string | null;
//# sourceMappingURL=auth-cookie.d.ts.map