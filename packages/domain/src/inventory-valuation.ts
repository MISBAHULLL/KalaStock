import { KalaDecimal, type DecimalValue } from "./index";
import {
  DomainCalculationError,
  QUANTITY_SCALE,
  quantizeDecimal,
  UNIT_COST_SCALE,
} from "./unit-conversion";

export const VALUE_SCALE = 6;

export interface StockBalanceState {
  readonly currentQty: string;
  readonly signedBookValue: string;
  readonly avgUnitCost: string | null;
  readonly lastKnownCost: string | null;
}

export interface NormalReceiptInput {
  readonly balance: StockBalanceState;
  readonly receiptQty: string;
  readonly receiptTotalCost: string;
}

export interface PositiveOutflowInput {
  readonly balance: StockBalanceState;
  readonly outflowQty: string;
}

export interface MovementValuationResult {
  readonly qtyDelta: string;
  readonly valueDelta: string;
  readonly unitCostSnapshot: string;
  readonly nextBalance: StockBalanceState;
}

function parseStrictDecimal(raw: string, fieldName: string): DecimalValue {
  try {
    const val = new KalaDecimal(raw);
    if (!val.isFinite()) {
      throw new Error("Non-finite");
    }
    return val;
  } catch {
    throw new DomainCalculationError("INVALID_DECIMAL", `Nilai ${fieldName} tidak valid.`);
  }
}

/**
 * Applies a normal positive stock receipt (opening balance, purchase, production output)
 * onto a non-negative stock balance (Q >= 0) using Moving Weighted Average (WMA).
 *
 * Non-negotiable rule (AGENTS.md & SDD §7): NEVER apply normal WMA to negative stock (Q < 0).
 */
export function applyNormalReceipt(input: NormalReceiptInput): MovementValuationResult {
  const currentQty = parseStrictDecimal(input.balance.currentQty, "currentQty");
  const currentValue = parseStrictDecimal(input.balance.signedBookValue, "signedBookValue");

  if (currentQty.lt(0)) {
    throw new DomainCalculationError(
      "NEGATIVE_STOCK_REQUIRES_SETTLEMENT",
      "Stok negatif tidak boleh diproses dengan WMA normal; gunakan alur settlement.",
    );
  }

  const receiptQty = parseStrictDecimal(input.receiptQty, "receiptQty").toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );
  const receiptCost = parseStrictDecimal(input.receiptTotalCost, "receiptTotalCost").toDecimalPlaces(
    VALUE_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );

  if (receiptQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas penerimaan harus lebih dari nol.");
  }
  if (receiptCost.lt(0)) {
    throw new DomainCalculationError("INVALID_COST", "Total biaya penerimaan tidak boleh negatif.");
  }

  const nextQty = currentQty.plus(receiptQty).toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextValue = currentValue.plus(receiptCost).toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
  const nextWma = nextValue.div(nextQty);
  const receiptUnitCost = receiptCost.div(receiptQty);

  const unitCostSnapshot = quantizeDecimal(receiptUnitCost, UNIT_COST_SCALE);

  return {
    qtyDelta: quantizeDecimal(receiptQty, QUANTITY_SCALE),
    valueDelta: quantizeDecimal(receiptCost, VALUE_SCALE),
    unitCostSnapshot,
    nextBalance: {
      currentQty: quantizeDecimal(nextQty, QUANTITY_SCALE),
      signedBookValue: quantizeDecimal(nextValue, VALUE_SCALE),
      avgUnitCost: quantizeDecimal(nextWma, UNIT_COST_SCALE),
      lastKnownCost: unitCostSnapshot,
    },
  };
}

export function applyPositiveOutflow(input: PositiveOutflowInput): MovementValuationResult {
  const currentQty = parseStrictDecimal(input.balance.currentQty, "currentQty");
  const currentValue = parseStrictDecimal(input.balance.signedBookValue, "signedBookValue");
  const outflowQty = parseStrictDecimal(input.outflowQty, "outflowQty").toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );

  if (outflowQty.lte(0)) {
    throw new DomainCalculationError("INVALID_QUANTITY", "Kuantitas keluar harus lebih dari nol.");
  }
  if (currentQty.lt(outflowQty)) {
    throw new DomainCalculationError(
      "INSUFFICIENT_STOCK",
      "Saldo stok tidak mencukupi untuk pengurangan positif.",
    );
  }

  const currentWma = currentValue.div(currentQty);
  const unitCostSnapshot = quantizeDecimal(currentWma, UNIT_COST_SCALE);

  let outflowCost: DecimalValue;
  let nextQty: DecimalValue;
  let nextValue: DecimalValue;
  let nextAvgUnitCost: string | null;

  if (outflowQty.eq(currentQty)) {
    outflowCost = currentValue;
    nextQty = new KalaDecimal(0);
    nextValue = new KalaDecimal(0);
    nextAvgUnitCost = null;
  } else {
    outflowCost = outflowQty
      .mul(currentValue)
      .div(currentQty)
      .toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    nextQty = currentQty.minus(outflowQty).toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);
    nextValue = currentValue.minus(outflowCost).toDecimalPlaces(VALUE_SCALE, KalaDecimal.ROUND_HALF_UP);
    nextAvgUnitCost = quantizeDecimal(nextValue.div(nextQty), UNIT_COST_SCALE);
  }

  const valueDelta = outflowCost.isZero()
    ? quantizeDecimal(new KalaDecimal(0), VALUE_SCALE)
    : quantizeDecimal(outflowCost.neg(), VALUE_SCALE);

  return {
    qtyDelta: quantizeDecimal(outflowQty.neg(), QUANTITY_SCALE),
    valueDelta,
    unitCostSnapshot,
    nextBalance: {
      currentQty: quantizeDecimal(nextQty, QUANTITY_SCALE),
      signedBookValue: quantizeDecimal(nextValue, VALUE_SCALE),
      avgUnitCost: nextAvgUnitCost,
      lastKnownCost: input.balance.lastKnownCost ?? unitCostSnapshot,
    },
  };
}

export { parseStrictDecimal };
