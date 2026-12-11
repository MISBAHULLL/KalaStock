export interface SessionValidityRecord {
    readonly expiresAt: Date;
    readonly revokedAt: Date | null;
}
export declare function validateCsrfOrigin(originHeader: string | undefined, allowedOrigins: readonly string[]): boolean;
export declare function isSessionValid(session: SessionValidityRecord | null, now?: Date): boolean;
//# sourceMappingURL=auth-security.d.ts.map