import { type CreateSupplierRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { SuppliersService } from "./suppliers.service";
export declare class SuppliersController {
    private readonly suppliersService;
    constructor(suppliersService: SuppliersService);
    listSuppliers(req: AuthenticatedRequest, search?: string): Promise<{
        items: readonly import("./suppliers.service").SupplierView[];
    }>;
    createSupplier(req: AuthenticatedRequest, body: CreateSupplierRequest): Promise<import("./suppliers.service").SupplierView>;
}
//# sourceMappingURL=suppliers.controller.d.ts.map