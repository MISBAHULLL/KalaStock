export declare const SENSITIVE_AUDIT_KEY_PATTERN: RegExp;
export declare const REDACTED_AUDIT_VALUE = "[REDACTED]";
/**
 * Protects against removing or demoting the sole active OWNER of an organization (SDD §4).
 */
export declare function assertLastOwnerProtected(params: {
    readonly currentRole: string;
    readonly currentStatus: string;
    readonly nextRole: string;
    readonly nextStatus: string;
    readonly activeOwnerCount: number;
}): void;
export declare function redactAuditValue(value: unknown): unknown;
export declare function redactAuditState(raw: unknown): Record<string, unknown> | null;
//# sourceMappingURL=team.helpers.d.ts.map