"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_TTL_MS = exports.SESSION_TTL_SECONDS = exports.SESSION_COOKIE_NAME = void 0;
exports.buildSetSessionCookieHeader = buildSetSessionCookieHeader;
exports.buildClearSessionCookieHeader = buildClearSessionCookieHeader;
exports.parseSessionCookie = parseSessionCookie;
exports.SESSION_COOKIE_NAME = "ks_session";
exports.SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari
exports.SESSION_TTL_MS = exports.SESSION_TTL_SECONDS * 1000;
/**
 * Builds a hardened Set-Cookie header value for opaque session tokens.
 * Always sets HttpOnly + SameSite=Lax + Path=/; adds Secure in production.
 */
function buildSetSessionCookieHeader(rawToken, options) {
    const maxAge = options.maxAgeSeconds ?? exports.SESSION_TTL_SECONDS;
    const directives = [
        `${exports.SESSION_COOKIE_NAME}=${rawToken}`,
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
function buildClearSessionCookieHeader(isProduction) {
    return buildSetSessionCookieHeader("", { isProduction, maxAgeSeconds: 0 });
}
/**
 * Extracts `ks_session` token from a raw HTTP Cookie header without external dependencies.
 */
function parseSessionCookie(cookieHeader) {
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
        if (name === exports.SESSION_COOKIE_NAME) {
            const value = pair.slice(eqIndex + 1).trim();
            return value.length > 0 ? value : null;
        }
    }
    return null;
}
//# sourceMappingURL=auth-cookie.js.map