import { type AuthUser, type LoginRequest, type RecoveryRequest, type RegisterRequest, type ResetPasswordRequest } from "@kalastock/contracts";
import { PrismaService } from "../../database/prisma.service";
import { type RecoveryMailerPort } from "./recovery-mailer.port";
export declare const RECOVERY_TOKEN_TTL_MS: number;
export declare const GENERIC_RECOVERY_MESSAGE = "Jika email terdaftar, tautan pemulihan password telah dikirim.";
export interface AuthSessionResult {
    readonly user: AuthUser;
    readonly rawSessionToken: string;
}
export declare class AuthService {
    private readonly prisma;
    private readonly recoveryMailer?;
    constructor(prisma: PrismaService, recoveryMailer?: RecoveryMailerPort | undefined);
    register(input: RegisterRequest, now?: Date): Promise<AuthSessionResult>;
    login(input: LoginRequest, previousRawToken?: string | null, now?: Date): Promise<AuthSessionResult>;
    logout(rawToken: string | null, now?: Date): Promise<void>;
    requestPasswordRecovery(input: RecoveryRequest, now?: Date): Promise<{
        readonly message: string;
    }>;
    resetPassword(input: ResetPasswordRequest, now?: Date): Promise<{
        readonly ok: true;
    }>;
}
//# sourceMappingURL=auth.service.d.ts.map