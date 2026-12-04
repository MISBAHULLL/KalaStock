import { Injectable } from "@nestjs/common";

export const RECOVERY_MAILER_TOKEN = "KALASTOCK_RECOVERY_MAILER";

export interface RecoveryMailerPort {
  sendPasswordResetEmail(email: string, rawResetToken: string): Promise<void>;
}

/**
 * Safe default mailer adapter for local/dev before SMTP provider is wired.
 * Intentionally NEVER logs `rawResetToken` (SDD §4 & T42).
 */
@Injectable()
export class NoopRecoveryMailer implements RecoveryMailerPort {
  async sendPasswordResetEmail(_email: string, _rawResetToken: string): Promise<void> {
    // Delivery delegated to real email provider in production deployment (KS-022).
  }
}
