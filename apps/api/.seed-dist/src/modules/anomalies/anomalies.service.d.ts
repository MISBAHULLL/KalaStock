import { type InvestigateAnomalyRequest, type ListAnomaliesQuery } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { type AnomalyCostAggregateStatus, type DeficitAggregateStatus } from "./anomalies.helpers";
export interface AnomalySettlementHistoryView {
    readonly id: string;
    readonly receiptMovementId: string;
    readonly qty: string;
    readonly receiptValue?: string;
    readonly provisionalValue?: string;
    readonly costAdjustmentAmount?: string | null;
    readonly postedAt: string;
}
export interface AnomalyDeficitView {
    readonly id: string;
    readonly salesItemConsumptionId: string;
    readonly originalQty: string;
    readonly remainingQty: string;
    readonly provisionalUnitCost?: string | null;
    readonly remainingProvisionalValue?: string;
    readonly sequence: string;
    readonly status: string;
    readonly settlements: readonly AnomalySettlementHistoryView[];
}
export interface StockAnomalyView {
    readonly id: string;
    readonly itemId: string;
    readonly itemSku: string;
    readonly itemName: string;
    readonly baseUnit: string;
    readonly deficitStatus: DeficitAggregateStatus;
    readonly costStatus: AnomalyCostAggregateStatus;
    readonly investigationStatus: string;
    readonly reason: string | null;
    readonly resolvedAt: string | null;
    readonly resolvedBy: string | null;
    readonly createdAt: string;
    readonly deficits: readonly AnomalyDeficitView[];
}
export declare class AnomaliesService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    listAnomalies(tenant: TenantContext, filters?: ListAnomaliesQuery): Promise<readonly StockAnomalyView[]>;
    investigateAnomaly(tenant: TenantContext, anomalyId: bigint, input: InvestigateAnomalyRequest, correlationId?: string): Promise<StockAnomalyView>;
    private toView;
}
//# sourceMappingURL=anomalies.service.d.ts.map