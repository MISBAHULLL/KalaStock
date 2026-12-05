import { KalaDecimal, type DecimalValue } from "./index";
import {
  applyPositiveOutflow,
  parseStrictDecimal,
  VALUE_SCALE,
  type StockBalanceState,
} from "./inventory-valuation";
import {
  DomainCalculationError,
  QUANTITY_SCALE,
  quantizeDecimal,
  UNIT_COST_SCALE,
} from "./unit-conversion";

export type CostStatus = "FINAL" | "PROVISIONAL" | "UNCOSTED";

export interface CreatedDeficitPlan {
  readonly originalQty: string;
  readonly remainingQty: string;
  readonly provisionalUnitCost: string | null;
  readonly remainingProvisionalValue: string;
}

export interface SaleConsumptionInput {
  readonly balance: StockBalanceState;
  readonly requiredQty: string;
}

export interface SaleConsumptionResult {
  readonly qtyDelta: string;
  readonly valueDelta: string;
  readonly coveredQty: string;
  readonly deficitQty: string;
  readonly knownCogs: string;
  readonly originalCogs: string | null;
  readonly costStatus: CostStatus;
  readonly deficitRecord: CreatedDeficitPlan | null;
  readonly nextBalance: StockBalanceState;
}

/**
 * Resolves the provisional unit cost reference for a sale deficit:
 * prefers the current positive WMA if stock was just exhausted, otherwise falls back to `lastKnownCost`.
 * Returns `null` when no cost basis exists (UNCOSTED per SDD §8 & AC-016).
 */
export function resolveDeficitReferenceCost(
  balance: StockBalanceState,
  coveredUnitCost: string | null,
): string | null {
  if (balance.lastKnownCost !== null) {
    return quantizeDecimal(
      parseStrictDecimal(balance.lastKnownCost, "lastKnownCost"),
      UNIT_COST_SCALE,
    );
  }
  if (coveredUnitCost !== null) {
    return quantizeDecimal(parseStrictDecimal(coveredUnitCost, "coveredUnitCost"), UNIT_COST_SCALE);
  }
  return null;
}

export function applySaleConsumption(input: SaleConsumptionInput): SaleConsumptionResult {
  const currentQty = parseStrictDecimal(input.balance.currentQty, "currentQty");
  const currentValue = parseStrictDecimal(input.balance.signedBookValue, "signedBookValue");
  const requiredQty = parseStrictDecimal(input.requiredQty, "requiredQty").toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );

  if (requiredQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas konsumsi harus lebih dari nol.");
  }

  if (currentQty.gte(requiredQty)) {
    const out = applyPositiveOutflow({
      balance: input.balance,
      outflowQty: quantizeDecimal(requiredQty, QUANTITY_SCALE),
    });
    const knownCogs = quantizeDecimal(
      parseStrictDecimal(out.valueDelta, "valueDelta").abs(),
      VALUE_SCALE,
    );

    return {
      qtyDelta: out.qtyDelta,
      valueDelta: out.valueDelta,
      coveredQty: quantizeDecimal(requiredQty, QUANTITY_SCALE),
      deficitQty: quantizeDecimal(new KalaDecimal(0), QUANTITY_SCALE),
      knownCogs,
      originalCogs: knownCogs,
      costStatus: "FINAL",
      deficitRecord: null,
      nextBalance: out.nextBalance,
    };
  }

  const coveredQty = currentQty.gt(0) ? currentQty : new KalaDecimal(0);
  const deficitQty = requiredQty
    .minus(coveredQty)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);

  let coveredCost = new KalaDecimal(0);
  let coveredUnitCost: string | null = null;
  if (coveredQty.gt(0)) {
    coveredCost = currentValue;
    coveredUnitCost = quantizeDecimal(currentValue.div(coveredQty), UNIT_COST_SCALE);
  }

  const provisionalUnitCost = resolveDeficitReferenceCost(input.balance, coveredUnitCost);

  let deficitValue: DecimalValue;
  let costStatus: CostStatus;
  let knownCogsDecimal: DecimalValue;
  let originalCogs: string | null;

  if (provisionalUnitCost !== null) {
    deficitValue = deficitQty
      .mul(new KalaDecimal(provisionalUnitCost))
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    costStatus = "PROVISIONAL";
    knownCogsDecimal = coveredCost.plus(deficitValue);
    originalCogs = quantizeDecimal(knownCogsDecimal, VALUE_SCALE);
  } else {
    deficitValue = new KalaDecimal(0);
    costStatus = "UNCOSTED";
    knownCogsDecimal = coveredCost;
    originalCogs = null;
  }

  const totalBookOutflow = coveredCost
    .plus(deficitValue)
    .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

  const valueDelta = totalBookOutflow.isZero()
    ? quantizeDecimal(new KalaDecimal(0), VALUE_SCALE)
    : quantizeDecimal(totalBookOutflow.neg(), VALUE_SCALE);

  const nextQty = currentQty
    .minus(requiredQty)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextValue = currentValue
    .minus(totalBookOutflow)
    .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

  const deficitQtyStr = quantizeDecimal(deficitQty, QUANTITY_SCALE);

  return {
    qtyDelta: quantizeDecimal(requiredQty.neg(), QUANTITY_SCALE),
    valueDelta,
    coveredQty: quantizeDecimal(coveredQty, QUANTITY_SCALE),
    deficitQty: deficitQtyStr,
    knownCogs: quantizeDecimal(knownCogsDecimal, VALUE_SCALE),
    originalCogs,
    costStatus,
    deficitRecord: {
      originalQty: deficitQtyStr,
      remainingQty: deficitQtyStr,
      provisionalUnitCost,
      remainingProvisionalValue: quantizeDecimal(deficitValue, VALUE_SCALE),
    },
    nextBalance: {
      currentQty: quantizeDecimal(nextQty, QUANTITY_SCALE),
      signedBookValue: quantizeDecimal(nextValue, VALUE_SCALE),
      avgUnitCost: null,
      lastKnownCost: provisionalUnitCost ?? input.balance.lastKnownCost,
    },
  };
}

export { applyPositiveOutflow, KalaDecimal, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, UNIT_COST_SCALE, VALUE_SCALE };
export type { DecimalValue };


export interface OpenDeficitState {
  readonly id: string;
  readonly sequence: bigint;
  readonly remainingQty: string;
  readonly provisionalUnitCost: string | null;
  readonly remainingProvisionalValue: string;
}

export interface ReceiptSettlementInput {
  readonly balance: StockBalanceState;
  readonly receiptQty: string;
  readonly receiptTotalCost: string;
  readonly openDeficits: readonly OpenDeficitState[];
}

export interface SettlementAllocation {
  readonly deficitId: string;
  readonly settledQty: string;
  readonly receiptValueAllocated: string;
  readonly provisionalValueAllocated: string;
  readonly inventoryValueDelta: string;
  readonly cogsAdjustment: string;
  readonly nextRemainingQty: string;
  readonly nextRemainingProvisionalValue: string;
  readonly nextStatus: "PARTIAL" | "SETTLED";
}

export interface ReceiptSettlementResult {
  readonly receiptQtyDelta: string;
  readonly receiptValueDelta: string;
  readonly receiptUnitCost: string;
  readonly allocations: readonly SettlementAllocation[];
  readonly totalInventoryValueAdjustment: string;
  readonly totalCogsAdjustment: string;
  readonly nextBalance: StockBalanceState;
}

function formatSignedScale(value: DecimalValue, scale: number): string {
  if (value.isZero()) {
    return quantizeDecimal(new KalaDecimal(0), scale);
  }
  return quantizeDecimal(value, scale);
}

export function settleReceiptAgainstDeficits(
  input: ReceiptSettlementInput,
): ReceiptSettlementResult {
  const currentQty = parseStrictDecimal(input.balance.currentQty, "currentQty");
  const currentValue = parseStrictDecimal(input.balance.signedBookValue, "signedBookValue");
  const receiptQty = parseStrictDecimal(input.receiptQty, "receiptQty").toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );
  const receiptTotalCost = parseStrictDecimal(
    input.receiptTotalCost,
    "receiptTotalCost",
  ).toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

  if (!currentQty.lt(0)) {
    throw new DomainCalculationError(
      "NO_NEGATIVE_DEFICIT",
      "Saldo tidak negatif; gunakan applyNormalReceipt.",
    );
  }
  if (receiptQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas penerimaan harus lebih dari nol.");
  }
  if (receiptTotalCost.lt(0)) {
    throw new DomainCalculationError("INVALID_COST", "Total biaya penerimaan tidak boleh negatif.");
  }

  const seenIds = new Set<string>();
  const activeDeficits: Array<{
    readonly raw: OpenDeficitState;
    readonly remQty: DecimalValue;
    readonly remProvVal: DecimalValue;
  }> = [];

  for (const d of input.openDeficits) {
    if (seenIds.has(d.id)) {
      throw new DomainCalculationError(
        "DUPLICATE_DEFICIT_ALLOCATION",
        `Defisit ${d.id} tidak boleh dialokasikan dua kali.`,
      );
    }
    seenIds.add(d.id);

    const remQty = parseStrictDecimal(d.remainingQty, "remainingQty").toDecimalPlaces(
      QUANTITY_SCALE,
      KalaDecimal.ROUND_HALF_UP,
    );
    const remProvVal = parseStrictDecimal(
      d.remainingProvisionalValue,
      "remainingProvisionalValue",
    ).toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

    if (remQty.gt(0)) {
      activeDeficits.push({ raw: d, remQty, remProvVal });
    }
  }

  activeDeficits.sort((a, b) =>
    a.raw.sequence < b.raw.sequence ? -1 : a.raw.sequence > b.raw.sequence ? 1 : 0,
  );

  let totalOpenDeficitQty = new KalaDecimal(0);
  for (const d of activeDeficits) {
    totalOpenDeficitQty = totalOpenDeficitQty.plus(d.remQty);
  }
  if (!totalOpenDeficitQty.eq(currentQty.abs())) {
    throw new DomainCalculationError(
      "DEFICIT_BALANCE_MISMATCH",
      "Total defisit terbuka tidak cocok dengan saldo negatif.",
    );
  }

  let remainingReceiptQty = receiptQty;
  let remainingReceiptValue = receiptTotalCost;
  let totalInvValAdj = new KalaDecimal(0);
  let totalCogsAdj = new KalaDecimal(0);
  const allocations: SettlementAllocation[] = [];

  for (const item of activeDeficits) {
    if (remainingReceiptQty.lte(0)) {
      break;
    }

    const allocQty = remainingReceiptQty.lt(item.remQty) ? remainingReceiptQty : item.remQty;

    const receiptValueAlloc = allocQty.eq(remainingReceiptQty)
      ? remainingReceiptValue
      : allocQty
          .mul(receiptTotalCost)
          .div(receiptQty)
          .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

    let provisionalValueAlloc: DecimalValue;
    let nextRemProvVal: DecimalValue;

    if (item.raw.provisionalUnitCost === null) {
      provisionalValueAlloc = new KalaDecimal(0);
      nextRemProvVal = new KalaDecimal(0);
    } else if (allocQty.eq(item.remQty)) {
      provisionalValueAlloc = item.remProvVal;
      nextRemProvVal = new KalaDecimal(0);
    } else {
      provisionalValueAlloc = allocQty
        .mul(item.remProvVal)
        .div(item.remQty)
        .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
      nextRemProvVal = item.remProvVal
        .minus(provisionalValueAlloc)
        .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    }

    const invValDelta = provisionalValueAlloc
      .minus(receiptValueAlloc)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    const cogsAdj = receiptValueAlloc
      .minus(provisionalValueAlloc)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

    remainingReceiptQty = remainingReceiptQty
      .minus(allocQty)
      .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
    remainingReceiptValue = remainingReceiptValue
      .minus(receiptValueAlloc)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

    totalInvValAdj = totalInvValAdj
      .plus(invValDelta)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    totalCogsAdj = totalCogsAdj
      .plus(cogsAdj)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);

    const nextDefRemQty = item.remQty
      .minus(allocQty)
      .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);

    allocations.push({
      deficitId: item.raw.id,
      settledQty: quantizeDecimal(allocQty, QUANTITY_SCALE),
      receiptValueAllocated: quantizeDecimal(receiptValueAlloc, VALUE_SCALE),
      provisionalValueAllocated: quantizeDecimal(provisionalValueAlloc, VALUE_SCALE),
      inventoryValueDelta: formatSignedScale(invValDelta, VALUE_SCALE),
      cogsAdjustment: formatSignedScale(cogsAdj, VALUE_SCALE),
      nextRemainingQty: quantizeDecimal(nextDefRemQty, QUANTITY_SCALE),
      nextRemainingProvisionalValue: quantizeDecimal(nextRemProvVal, VALUE_SCALE),
      nextStatus: nextDefRemQty.isZero() ? "SETTLED" : "PARTIAL",
    });
  }

  const nextQty = currentQty
    .plus(receiptQty)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextValue = currentValue
    .plus(receiptTotalCost)
    .plus(totalInvValAdj)
    .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextAvgUnitCost = nextQty.gt(0)
    ? quantizeDecimal(nextValue.div(nextQty), UNIT_COST_SCALE)
    : null;
  const receiptUnitCost = quantizeDecimal(receiptTotalCost.div(receiptQty), UNIT_COST_SCALE);

  return {
    receiptQtyDelta: quantizeDecimal(receiptQty, QUANTITY_SCALE),
    receiptValueDelta: quantizeDecimal(receiptTotalCost, VALUE_SCALE),
    receiptUnitCost,
    allocations,
    totalInventoryValueAdjustment: formatSignedScale(totalInvValAdj, VALUE_SCALE),
    totalCogsAdjustment: formatSignedScale(totalCogsAdj, VALUE_SCALE),
    nextBalance: {
      currentQty: formatSignedScale(nextQty, QUANTITY_SCALE),
      signedBookValue: formatSignedScale(nextValue, VALUE_SCALE),
      avgUnitCost: nextAvgUnitCost,
      lastKnownCost: receiptUnitCost,
    },
  };
}

export { formatSignedScale };
