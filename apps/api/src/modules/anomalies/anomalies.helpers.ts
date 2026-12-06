import { ERROR_CODES, type AnomalyInvestigationStatus } from "@kalastock/contracts";
import { DomainException } from "../../common/errors/domain.exception";

export type DeficitAggregateStatus = "OPEN" | "PARTIAL" | "SETTLED";
export type AnomalyCostAggregateStatus = "FINAL" | "PROVISIONAL" | "UNCOSTED";

export interface DeficitStatusSnapshot {
  readonly status: string;
  readonly consumptionCostStatus: string;
}

export function assertValidAnomalyTransition(
  currentStatus: string,
  _nextStatus: Exclude<AnomalyInvestigationStatus, "OPEN">,
): void {
  if (currentStatus === "RESOLVED") {
    throw new DomainException(
      ERROR_CODES.TRANSACTION_IMMUTABLE,
      "Anomali yang sudah RESOLVED tidak dapat diubah kembali.",
    );
  }

  if (currentStatus !== "OPEN" && currentStatus !== "INVESTIGATING") {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      `Status investigasi anomali saat ini tidak valid: ${currentStatus}.`,
    );
  }
}

/**
 * Computes the separated Deficit Status and Cost Status for an anomaly (FR-NEG-012),
 * strictly independent from `stock_anomalies.investigation_status`.
 */
export function deriveAnomalyAggregateStatuses(
  deficits: readonly DeficitStatusSnapshot[],
): {
  readonly deficitStatus: DeficitAggregateStatus;
  readonly costStatus: AnomalyCostAggregateStatus;
} {
  if (deficits.length === 0) {
    return { deficitStatus: "SETTLED", costStatus: "FINAL" };
  }

  const allSettled = deficits.every((d) => d.status === "SETTLED");
  const anyTouched = deficits.some((d) => d.status === "PARTIAL" || d.status === "SETTLED");
  const deficitStatus: DeficitAggregateStatus = allSettled
    ? "SETTLED"
    : anyTouched
      ? "PARTIAL"
      : "OPEN";

  const hasOpenUncosted = deficits.some(
    (d) => d.status !== "SETTLED" && d.consumptionCostStatus === "UNCOSTED",
  );
  const hasOpenProvisional = deficits.some(
    (d) => d.status !== "SETTLED" && d.consumptionCostStatus === "PROVISIONAL",
  );

  const costStatus: AnomalyCostAggregateStatus = hasOpenUncosted
    ? "UNCOSTED"
    : hasOpenProvisional
      ? "PROVISIONAL"
      : "FINAL";

  return { deficitStatus, costStatus };
}

export { DomainException, ERROR_CODES };
