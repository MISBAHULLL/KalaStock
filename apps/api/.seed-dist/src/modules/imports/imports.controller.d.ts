import { type StageCsvImportRequest, type UpsertPosMenuMappingRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { ImportsService } from "./imports.service";
export declare class ImportsController {
    private readonly importsService;
    constructor(importsService: ImportsService);
    listMappings(req: AuthenticatedRequest): Promise<{
        items: readonly import("./imports.service").PosMenuMappingView[];
    }>;
    upsertMapping(req: AuthenticatedRequest, body: UpsertPosMenuMappingRequest): Promise<import("./imports.service").PosMenuMappingView>;
    stageCsvImport(req: AuthenticatedRequest, body: StageCsvImportRequest): Promise<import("./imports.service").ImportBatchView>;
    processImportBatch(req: AuthenticatedRequest, rawId: string): Promise<import("./imports.service").ImportBatchView>;
    getImportBatch(req: AuthenticatedRequest, rawId: string): Promise<import("./imports.service").ImportBatchView>;
}
//# sourceMappingURL=imports.controller.d.ts.map