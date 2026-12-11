export declare const RECOVERY_MAILER_TOKEN = "KALASTOCK_RECOVERY_MAILER";
export interface RecoveryMailerPort {
    sendPasswordResetEmail(email: string, rawResetToken: string): Promise<void>;
}
/**
 * Safe default mailer adapter for local/dev before SMTP provider is wired.
 * Intentionally NEVER logs `rawResetToken` (SDD §4 & T42).
 */
export declare class NoopRecoveryMailer implements RecoveryMailerPort {
    sendPasswordResetEmail(_email: string, _rawResetToken: string): Promise<void>;
}
//# sourceMappingURL=recovery-mailer.port.d.ts.map