import { type CanActivate, type ExecutionContext } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
export declare class AuthGuard implements CanActivate {
    private readonly prisma;
    constructor(prisma: PrismaService);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
//# sourceMappingURL=auth.guard.d.ts.map