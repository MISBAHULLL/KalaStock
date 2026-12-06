import { createHash } from "node:crypto";
import { ERROR_CODES, type SalesOrderLineInput } from "@kalastock/contracts";
import {
  DISPLAY_AMOUNT_SCALE,
  KalaDecimal,
  parseStrictDecimal,
  quantizeDecimal,
  VALUE_SCALE,
  type CostStatus,
} from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";

export interface ConsumptionCostSnapshot {
  readonly knownCost: string;
  readonly originalCost: string | null;
  readonly costStatus: CostStatus;
}

export interface SalesOrderRollup {
  readonly grossRevenue: string;
  readonly discount: string;
  readonly netRevenue: string;
  readonly knownCogs: string;
  readonly originalCogs: string | null;
  readonly costingStatus: CostStatus;
}

/**
 * Normalizes an external receipt number into a deterministic canonical key (SDD §5 & T17).
 */
export function buildCanonicalReceiptKey(externalReceiptNo: string): string {
  const normalized = externalReceiptNo.trim().replace(/\s+/g, " ").toUpperCase();
  if (normalized.length === 0) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Nomor struk tidak boleh kosong.");
  }
  return normalized;
}

/**
 * Computes a deterministic SHA-256 receipt fingerprint across canonicalized receipt content (T17, T18).
 * Preserves duplicate legitimate lines while remaining stable regardless of line insertion order.
 */
export function computeReceiptFingerprint(input: {
  readonly outletId: bigint;
  readonly sourceSystem: string;
  readonly canonicalReceiptKey: string;
  readonly soldAt: Date;
  readonly items: readonly SalesOrderLineInput[];
}): string {
  const normalizedLines = input.items
    .map((line) => ({
      itemId: line.isNonStock ? null : (line.itemId ?? null),
      isNonStock: line.isNonStock,
      qtySold: quantizeDecimal(parseStrictDecimal(line.qtySold, "qtySold"), 6),
      unitPrice: quantizeDecimal(parseStrictDecimal(line.unitPrice, "unitPrice"), 2),
      discount: quantizeDecimal(parseStrictDecimal(line.discount, "discount"), 2),
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

  const canonical = JSON.stringify({
    outletId: input.outletId.toString(),
    sourceSystem: input.sourceSystem,
    canonicalReceiptKey: input.canonicalReceiptKey,
    soldAt: input.soldAt.toISOString(),
    items: normalizedLines,
  });

  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function computeSalesOrderTotalsAndCostingStatus(
  lines: readonly SalesOrderLineInput[],
  consumptions: readonly ConsumptionCostSnapshot[],
): SalesOrderRollup {
  let grossAcc = new KalaDecimal(0);
  let discountAcc = new KalaDecimal(0);

  for (const line of lines) {
    const qty = parseStrictDecimal(line.qtySold, "qtySold");
    const unitPrice = parseStrictDecimal(line.unitPrice, "unitPrice");
    const lineDiscount = parseStrictDecimal(line.discount, "discount");
    const lineGross = qty.times(unitPrice);

    if (lineDiscount.gt(lineGross)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Diskon baris penjualan tidak boleh melebihi total bruto baris tersebut.",
      );
    }

    grossAcc = grossAcc.plus(lineGross);
    discountAcc = discountAcc.plus(lineDiscount);
  }

  const netAcc = grossAcc.minus(discountAcc);

  let knownCogsAcc = new KalaDecimal(0);
  let originalCogsAcc = new KalaDecimal(0);
  let hasUncosted = false;
  let hasProvisional = false;

  for (const c of consumptions) {
    knownCogsAcc = knownCogsAcc.plus(parseStrictDecimal(c.knownCost, "knownCost"));

    if (c.costStatus === "UNCOSTED" || c.originalCost === null) {
      hasUncosted = true;
    } else {
      if (c.costStatus === "PROVISIONAL") {
        hasProvisional = true;
      }
      originalCogsAcc = originalCogsAcc.plus(
        parseStrictDecimal(c.originalCost, "originalCost"),
      );
    }
  }

  const costingStatus: CostStatus = hasUncosted
    ? "UNCOSTED"
    : hasProvisional
      ? "PROVISIONAL"
      : "FINAL";

  return {
    grossRevenue: quantizeDecimal(grossAcc, DISPLAY_AMOUNT_SCALE),
    discount: quantizeDecimal(discountAcc, DISPLAY_AMOUNT_SCALE),
    netRevenue: quantizeDecimal(netAcc, DISPLAY_AMOUNT_SCALE),
    knownCogs: quantizeDecimal(knownCogsAcc, VALUE_SCALE),
    originalCogs: hasUncosted ? null : quantizeDecimal(originalCogsAcc, VALUE_SCALE),
    costingStatus,
  };
}

export function computeSalesOrderItemOriginalCogs(
  consumptionsForLine: readonly ConsumptionCostSnapshot[],
): string | null {
  if (consumptionsForLine.length === 0) {
    return "0.000000";
  }

  let acc = new KalaDecimal(0);
  for (const c of consumptionsForLine) {
    if (c.costStatus === "UNCOSTED" || c.originalCost === null) {
      return null;
    }
    acc = acc.plus(parseStrictDecimal(c.originalCost, "originalCost"));
  }

  return quantizeDecimal(acc, VALUE_SCALE);
}

export { DISPLAY_AMOUNT_SCALE, DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE };
