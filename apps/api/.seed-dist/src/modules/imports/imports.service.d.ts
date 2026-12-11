import { type StageCsvImportRequest, type UpsertPosMenuMappingRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { SalesService } from "../sales/sales.service";
export interface PosMenuMappingView {
    readonly id: string;
    readonly sourceSystem: string;
    readonly externalItemKey: string;
    readonly variantKey: string;
    readonly itemId: string | null;
    readonly isNonStock: boolean;
    readonly qtyMultiplier: string;
}
export interface ImportBatchResultSummary {
    readonly totalRows: number;
    readonly validRows: number;
    readonly invalidRows: number;
    readonly totalReceipts: number;
    readonly postedReceipts: number;
    readonly duplicateReceipts: number;
    readonly conflictReceipts: number;
    readonly unmappedReceipts: number;
    readonly invalidReceipts: number;
    readonly failedReceipts: number;
}
export interface ImportRowView {
    readonly id: string;
    readonly rowNo: number;
    readonly canonicalReceiptKey: string | null;
    readonly status: string;
    readonly errorCode: string | null;
}
export interface ImportBatchView {
    readonly id: string;
    readonly sourceSystem: string;
    readonly fileHash: string;
    readonly status: string;
    readonly result: ImportBatchResultSummary;
    readonly createdAt: string;
    readonly rows: readonly ImportRowView[];
}
export declare class ImportsService {
    private readonly prisma;
    private readonly salesService;
    constructor(prisma: PrismaService, salesService: SalesService);
    upsertPosMenuMapping(tenant: TenantContext, input: UpsertPosMenuMappingRequest): Promise<PosMenuMappingView>;
    listPosMenuMappings(tenant: TenantContext): Promise<readonly PosMenuMappingView[]>;
    /**
     * Parses, validates, and stages a CSV file into `import_batches` + `import_rows` (T37).
     */
    stageCsvImport(tenant: TenantContext, input: StageCsvImportRequest): Promise<ImportBatchView>;
    /**
     * Processes (or resumes after crash / after adding missing menu mappings) a staged CSV batch
     * receipt-by-receipt through `SalesService.postManualSale` (T17, T18, T37, T45).
     */
    processImportBatch(tenant: TenantContext, batchId: bigint, options?: {
        readonly afterReceiptProcessedHook?: (canonicalReceiptKey: string, processedCount: number) => Promise<void>;
    }): Promise<ImportBatchView>;
    getImportBatch(tenant: TenantContext, batchId: bigint): Promise<ImportBatchView>;
    private updateRowStatuses;
    private toView;
}
//# sourceMappingURL=imports.service.d.ts.map