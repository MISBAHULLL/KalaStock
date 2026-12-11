import { type CostSimulatorRequest, type ExportCsvReportQuery, type InventoryReportQuery, type ProfitabilityReportQuery } from "@kalastock/contracts";
import { type ProfitabilityReportSummary, type RecipeCostSimulationResult } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { type InventoryReportTotals } from "./reports.helpers";
export interface ProfitabilityOrderRowView {
    readonly id: string;
    readonly externalReceiptNo: string | null;
    readonly sourceSystem: string;
    readonly soldAt: string;
    readonly netRevenue: string;
    readonly originalCogs: string | null;
    readonly knownCogs: string;
    readonly costingStatus: string;
}
export interface ProfitabilityReportView {
    readonly readOnly: true;
    readonly outletId: string;
    readonly period: {
        readonly from: string | null;
        readonly to: string | null;
    };
    readonly summary: ProfitabilityReportSummary;
    readonly orders: readonly ProfitabilityOrderRowView[];
    readonly adjustments: readonly {
        readonly id: string;
        readonly itemId: string;
        readonly amount: string;
        readonly kind: string;
        readonly reason: string;
        readonly postedAt: string;
    }[];
}
export interface InventoryReportView {
    readonly readOnly: true;
    readonly outletId: string;
    readonly totals: InventoryReportTotals;
    readonly items: readonly Record<string, unknown>[];
}
export interface CostSimulatorResponseView extends RecipeCostSimulationResult {
    readonly recipeId: string;
    readonly recipeVersion: number;
    readonly outputItemId: string;
    readonly outputItemSku: string;
    readonly outputItemName: string;
    readonly asOf: string;
}
export interface ExportCsvReportResult {
    readonly filename: string;
    readonly contentType: "text/csv; charset=utf-8";
    readonly csv: string;
    readonly rowCount: number;
}
export declare class ReportsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private assertCostRead;
    /**
     * Read-only Profitability Report (FR-REPORT-002..015, T24, T32, T36).
     * Never modifies posted orders or cost snapshots; attributes cost_adjustments strictly by cutoffAt.
     */
    getProfitabilityReport(tenant: TenantContext, query: ProfitabilityReportQuery): Promise<ProfitabilityReportView>;
    /**
     * Read-only Inventory Valuation & Stock Alert Report (FR-REPORT-004, FR-REPORT-005, T36).
     * Redacts cost fields completely for unauthorized STAFF roles.
     */
    getInventoryReport(tenant: TenantContext, query?: InventoryReportQuery): Promise<InventoryReportView>;
    /**
     * Read-only What-If Cost Simulator (FR-COST-010, FR-COST-011, T36, T38).
     * Guaranteed ZERO writes to database, stock_movements, or recipes.
     */
    simulateCost(tenant: TenantContext, input: CostSimulatorRequest): Promise<CostSimulatorResponseView>;
    /**
     * Formula-safe CSV report export (FR-REPORT-014, T36, T39).
     */
    exportCsvReport(tenant: TenantContext, query: ExportCsvReportQuery): Promise<ExportCsvReportResult>;
}
//# sourceMappingURL=reports.service.d.ts.map