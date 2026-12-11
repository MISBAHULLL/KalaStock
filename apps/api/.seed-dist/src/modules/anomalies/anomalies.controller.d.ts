import { type InvestigateAnomalyRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { AnomaliesService } from "./anomalies.service";
export declare class AnomaliesController {
    private readonly anomaliesService;
    constructor(anomaliesService: AnomaliesService);
    listAnomalies(req: AuthenticatedRequest, rawQuery: Record<string, unknown>): Promise<{
        items: readonly import("./anomalies.service").StockAnomalyView[];
    }>;
    investigateAnomaly(req: AuthenticatedRequest, rawId: string, body: InvestigateAnomalyRequest): Promise<import("./anomalies.service").StockAnomalyView>;
}
//# sourceMappingURL=anomalies.controller.d.ts.map