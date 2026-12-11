import { type CostSimulatorRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { ReportsService } from "./reports.service";
interface CsvHttpResponse {
    setHeader(name: string, value: string): unknown;
    status(code: number): {
        send(body: string): unknown;
    };
}
export declare class ReportsController {
    private readonly reportsService;
    constructor(reportsService: ReportsService);
    getProfitability(req: AuthenticatedRequest, rawQuery: Record<string, unknown>): Promise<import("./reports.service").ProfitabilityReportView>;
    getInventory(req: AuthenticatedRequest, rawQuery: Record<string, unknown>): Promise<import("./reports.service").InventoryReportView>;
    exportCsv(req: AuthenticatedRequest, rawQuery: Record<string, unknown>, res: CsvHttpResponse): Promise<void>;
}
export declare class CostSimulatorController {
    private readonly reportsService;
    constructor(reportsService: ReportsService);
    simulate(req: AuthenticatedRequest, body: CostSimulatorRequest): Promise<import("./reports.service").CostSimulatorResponseView>;
}
export {};
//# sourceMappingURL=reports.controller.d.ts.map