import { KalaDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE } from "@kalastock/domain";

export interface BalanceProjectionSnapshot {
  readonly itemId: bigint;
  readonly currentQty: string;
  readonly signedBookValue: string;
}

export interface LedgerAggregateSnapshot {
  readonly itemId: bigint;
  readonly sumQtyDelta: string;
  readonly sumValueDelta: string;
}

export interface ReconciliationDiscrepancy {
  readonly itemId: string;
  readonly projectedQty: string;
  readonly ledgerQty: string;
  readonly qtyDiff: string;
  readonly projectedValue: string;
  readonly ledgerValue: string;
  readonly valueDiff: string;
}

export function detectLedgerDiscrepancies(
  projections: readonly BalanceProjectionSnapshot[],
  ledgerAggregates: readonly LedgerAggregateSnapshot[],
): ReconciliationDiscrepancy[] {
  const projByItem = new Map<bigint, BalanceProjectionSnapshot>();
  for (const p of projections) {
    projByItem.set(p.itemId, p);
  }

  const ledgerByItem = new Map<bigint, LedgerAggregateSnapshot>();
  for (const l of ledgerAggregates) {
    ledgerByItem.set(l.itemId, l);
  }

  const allItemIds = Array.from(
    new Set<bigint>([...projByItem.keys(), ...ledgerByItem.keys()]),
  ).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const discrepancies: ReconciliationDiscrepancy[] = [];

  for (const itemId of allItemIds) {
    const proj = projByItem.get(itemId);
    const ledger = ledgerByItem.get(itemId);

    const projectedQty = new KalaDecimal(proj?.currentQty ?? "0");
    const ledgerQty = new KalaDecimal(ledger?.sumQtyDelta ?? "0");
    const projectedValue = new KalaDecimal(proj?.signedBookValue ?? "0");
    const ledgerValue = new KalaDecimal(ledger?.sumValueDelta ?? "0");

    const qtyDiff = projectedQty.minus(ledgerQty);
    const valueDiff = projectedValue.minus(ledgerValue);

    if (!qtyDiff.isZero() || !valueDiff.isZero()) {
      discrepancies.push({
        itemId: itemId.toString(),
        projectedQty: quantizeDecimal(projectedQty, QUANTITY_SCALE),
        ledgerQty: quantizeDecimal(ledgerQty, QUANTITY_SCALE),
        qtyDiff: quantizeDecimal(qtyDiff, QUANTITY_SCALE),
        projectedValue: quantizeDecimal(projectedValue, VALUE_SCALE),
        ledgerValue: quantizeDecimal(ledgerValue, VALUE_SCALE),
        valueDiff: quantizeDecimal(valueDiff, VALUE_SCALE),
      });
    }
  }

  return discrepancies;
}

export { KalaDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE };