import type { CreateSupplierRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
export interface SupplierView {
    readonly id: string;
    readonly name: string;
    readonly isActive: boolean;
}
export declare class SuppliersService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    createSupplier(tenant: TenantContext, input: CreateSupplierRequest): Promise<SupplierView>;
    listSuppliers(tenant: TenantContext, search?: string): Promise<readonly SupplierView[]>;
}
//# sourceMappingURL=suppliers.service.d.ts.map