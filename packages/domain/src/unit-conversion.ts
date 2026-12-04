import { KalaDecimal, type DecimalValue } from "./index";

export const QUANTITY_SCALE = 6;
export const UNIT_COST_SCALE = 10;

export type BaseUnit = "gram" | "ml" | "pcs";

export interface PurchaseConversionInput {
  readonly purchaseQty: string;
  readonly toBaseMultiplier: string;
  readonly totalCost: string;
  readonly baseUnit: BaseUnit;
}

export interface PurchaseConversionOutput {
  readonly conversionSnapshot: string;
  readonly baseQtyAdded: string;
  readonly unitCost: string;
}

export class DomainCalculationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DomainCalculationError";
  }
}

/**
 * Quantizes a KalaDecimal value using ROUND_HALF_UP to fixed storage scale.
 */
export function quantizeDecimal(value: DecimalValue, scale: number): string {
  return value.toDecimalPlaces(scale, KalaDecimal.ROUND_HALF_UP).toFixed(scale);
}

export function convertPurchaseToBaseUnit(
  input: PurchaseConversionInput,
): PurchaseConversionOutput {
  let qty: DecimalValue;
  let multiplier: DecimalValue;
  let cost: DecimalValue;

  try {
    qty = new KalaDecimal(input.purchaseQty);
    multiplier = new KalaDecimal(input.toBaseMultiplier);
    cost = new KalaDecimal(input.totalCost);
  } catch {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Format angka konversi tidak valid.",
    );
  }

  if (!qty.isFinite() || qty.lte(0)) {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Kuantitas pembelian harus lebih dari nol.",
    );
  }

  if (!multiplier.isFinite() || multiplier.lte(0)) {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Faktor konversi harus lebih dari nol.",
    );
  }

  if (!cost.isFinite() || cost.lt(0)) {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Total biaya tidak boleh negatif.",
    );
  }

  const quantizedMultiplier = multiplier.toDecimalPlaces(
    QUANTITY_SCALE,
    KalaDecimal.ROUND_HALF_UP,
  );
  const quantizedBaseQty = qty
    .mul(quantizedMultiplier)
    .toDecimalPlaces(QUANTITY_SCALE, KalaDecimal.ROUND_HALF_UP);

  if (quantizedBaseQty.lte(0)) {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Kuantitas hasil konversi terbulatkan menjadi nol.",
    );
  }

  if (input.baseUnit === "pcs" && !quantizedBaseQty.isInteger()) {
    throw new DomainCalculationError(
      "INVALID_UNIT_CONVERSION",
      "Kuantitas untuk satuan pcs harus berupa bilangan bulat.",
    );
  }

  const unitCost = cost.div(quantizedBaseQty);

  return {
    conversionSnapshot: quantizeDecimal(quantizedMultiplier, QUANTITY_SCALE),
    baseQtyAdded: quantizeDecimal(quantizedBaseQty, QUANTITY_SCALE),
    unitCost: quantizeDecimal(unitCost, UNIT_COST_SCALE),
  };
}
