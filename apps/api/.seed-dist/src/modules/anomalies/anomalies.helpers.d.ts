import { ERROR_CODES, type AnomalyInvestigationStatus } from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";
export type DeficitAggregateStatus = "OPEN" | "PARTIAL" | "SETTLED";
export type AnomalyCostAggregateStatus = "FINAL" | "PROVISIONAL" | "UNCOSTED";
export interface DeficitStatusSnapshot {
    readonly status: string;
    readonly consumptionCostStatus: string;
}
export declare function assertValidAnomalyTransition(currentStatus: string, _nextStatus: Exclude<AnomalyInvestigationStatus, "OPEN">): void;
/**
 * Computes the separated Deficit Status and Cost Status for an anomaly (FR-NEG-012),
 * strictly independent from `stock_anomalies.investigation_status`.
 */
export declare function deriveAnomalyAggregateStatuses(deficits: readonly DeficitStatusSnapshot[]): {
    readonly deficitStatus: DeficitAggregateStatus;
    readonly costStatus: AnomalyCostAggregateStatus;
};
export { DomainException, ERROR_CODES };
//# sourceMappingURL=anomalies.helpers.d.ts.map