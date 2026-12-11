"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateCsrfOrigin = validateCsrfOrigin;
exports.isSessionValid = isSessionValid;
function validateCsrfOrigin(originHeader, allowedOrigins) {
    if (!originHeader || originHeader === "null") {
        return false;
    }
    let parsedOrigin;
    try {
        parsedOrigin = new URL(originHeader);
    }
    catch {
        return false;
    }
    if ((parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") ||
        parsedOrigin.origin === "null") {
        return false;
    }
    for (const allowed of allowedOrigins) {
        try {
            const allowedUrl = new URL(allowed);
            if (parsedOrigin.origin === allowedUrl.origin) {
                return true;
            }
        }
        catch {
            continue;
        }
    }
    return false;
}
function isSessionValid(session, now = new Date()) {
    if (session === null) {
        return false;
    }
    if (session.revokedAt !== null) {
        return false;
    }
    return session.expiresAt.getTime() > now.getTime();
}
//# sourceMappingURL=auth-security.js.map