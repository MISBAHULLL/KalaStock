import { type CanActivate, type ExecutionContext } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
/**
 * Verifies active organization & outlet membership for the authenticated user.
 * Request headers `x-organization-id` and `x-outlet-id` are ONLY selectors, never proof of access.
 */
export declare class TenantGuard implements CanActivate {
    private readonly prisma;
    constructor(prisma: PrismaService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
//# sourceMappingURL=tenant.guard.d.ts.map