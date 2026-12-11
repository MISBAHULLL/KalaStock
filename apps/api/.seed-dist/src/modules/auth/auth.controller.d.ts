import { type LoginRequest, type RecoveryRequest, type RegisterRequest, type ResetPasswordRequest } from "@kalastock/contracts";
import type { HttpRequestWithId, HttpResponseLike } from "../../common/http/request-id.middleware";
import { AuthService } from "./auth.service";
export declare class AuthController {
    private readonly authService;
    private readonly loginLimiter;
    private readonly recoveryLimiter;
    constructor(authService: AuthService);
    private isProduction;
    private getAllowedOrigins;
    private enforceRateLimit;
    register(body: RegisterRequest, res: HttpResponseLike): Promise<{
        user: {
            status: string;
            email: string;
            id: string;
            createdAt: string;
        };
    }>;
    login(body: LoginRequest, req: HttpRequestWithId, res: HttpResponseLike): Promise<{
        user: {
            status: string;
            email: string;
            id: string;
            createdAt: string;
        };
    }>;
    logout(req: HttpRequestWithId, res: HttpResponseLike): Promise<{
        ok: boolean;
    }>;
    recovery(body: RecoveryRequest, req: HttpRequestWithId): Promise<{
        readonly message: string;
    }>;
    reset(body: ResetPasswordRequest): Promise<{
        readonly ok: true;
    }>;
}
//# sourceMappingURL=auth.controller.d.ts.map