import type { PostOpeningBalanceRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { InventoryDomainService, type PostInventoryResult } from "../inventory/inventory-domain.service";
export declare class OpeningBalanceService {
    private readonly prisma;
    private readonly inventoryDomain;
    constructor(prisma: PrismaService, inventoryDomain: InventoryDomainService);
    postOpeningBalance(tenant: TenantContext, idempotencyKey: string, input: PostOpeningBalanceRequest): Promise<PostInventoryResult>;
}
//# sourceMappingURL=opening-balance.service.d.ts.map