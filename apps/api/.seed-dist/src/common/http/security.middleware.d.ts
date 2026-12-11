import { type NestMiddleware } from "@nestjs/common";
import type { HttpRequestWithId, HttpResponseLike } from "./request-id.middleware";
export interface HttpSecurityRequest extends HttpRequestWithId {
    method?: string;
    originalUrl?: string;
    url?: string;
    ip?: string;
}
/**
 * Defense-in-depth HTTP security middleware (SDD §4, T39):
 * 1. Applies strict security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, `no-store`).
 * 2. Enforces `Origin` CSRF validation on state-changing requests.
 * 3. Enforces sliding-window brute-force rate limiting on auth login/register/recovery endpoints.
 */
export declare class SecurityHardeningMiddleware implements NestMiddleware {
    private readonly buckets;
    use(req: HttpSecurityRequest, res: HttpResponseLike, next: () => void): void;
}
//# sourceMappingURL=security.middleware.d.ts.map