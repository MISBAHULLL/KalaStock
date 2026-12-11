"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NoopRecoveryMailer = exports.RECOVERY_MAILER_TOKEN = void 0;
const common_1 = require("@nestjs/common");
exports.RECOVERY_MAILER_TOKEN = "KALASTOCK_RECOVERY_MAILER";
/**
 * Safe default mailer adapter for local/dev before SMTP provider is wired.
 * Intentionally NEVER logs `rawResetToken` (SDD §4 & T42).
 */
let NoopRecoveryMailer = class NoopRecoveryMailer {
    async sendPasswordResetEmail(_email, _rawResetToken) {
        // Delivery delegated to real email provider in production deployment (KS-022).
    }
};
exports.NoopRecoveryMailer = NoopRecoveryMailer;
exports.NoopRecoveryMailer = NoopRecoveryMailer = __decorate([
    (0, common_1.Injectable)()
], NoopRecoveryMailer);
//# sourceMappingURL=recovery-mailer.port.js.map