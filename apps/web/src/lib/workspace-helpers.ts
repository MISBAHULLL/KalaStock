export interface InventoryBalanceRow {
  readonly id: string;
  readonly itemId: string;
  readonly sku: string;
  readonly name: string;
  readonly baseUnit: string;
  readonly currentQty: string;
  readonly reorderPointQty: string;
  readonly version: string;
  readonly signedBookValue?: string;
  readonly avgUnitCost?: string | null;
  readonly lastKnownCost?: string | null;
}

export interface InventoryDashboardSummary {
  readonly totalItems: number;
  readonly positiveItemCount: number;
  readonly negativeItemCount: number;
  readonly lowStockItemCount: number;
  /** Sum of positive signedBookValue (2 dp string), or null when cost fields are redacted for STAFF (T36). */
  readonly positiveStockValue: string | null;
  /** Sum of |negative signedBookValue| (2 dp string), or null when cost fields are redacted for STAFF (T36). */
  readonly negativeDeficitValue: string | null;
}

/**
 * Parses a decimal string into a scaled BigInt (micro-units = 10^6) without JS Number precision loss.
 */
export function parseDecimalToMicros(raw: string): bigint {
  const trimmed = raw.trim();
  const isNeg = trimmed.startsWith("-");
  const unsigned = isNeg ? trimmed.slice(1) : trimmed;
  const [intPart = "0", fracPart = ""] = unsigned.split(".");
  const paddedFrac = (fracPart + "000000").slice(0, 6);
  const micros = BigInt(intPart || "0") * 1_000_000n + BigInt(paddedFrac);
  return isNeg ? -micros : micros;
}

/**
 * Converts scaled micro-units (10^6) back to a 2-decimal display string (ROUND_HALF_UP).
 */
export function formatMicrosTo2Dp(micros: bigint): string {
  const isNeg = micros < 0n;
  const abs = isNeg ? -micros : micros;
  // Convert 10^6 -> 10^2 (cents) with half-up rounding (+5000 / 10000)
  const cents = (abs + 5_000n) / 10_000n;
  const whole = cents / 100n;
  const frac = (cents % 100n).toString().padStart(2, "0");
  if (cents === 0n) return "0.00";
  return `${isNeg ? "-" : ""}${whole.toString()}.${frac}`;
}

export function summarizeInventoryDashboard(
  balances: readonly InventoryBalanceRow[],
): InventoryDashboardSummary {
  if (balances.length === 0) {
    return {
      totalItems: 0,
      positiveItemCount: 0,
      negativeItemCount: 0,
      lowStockItemCount: 0,
      positiveStockValue: "0.00",
      negativeDeficitValue: "0.00",
    };
  }

  let positiveItemCount = 0;
  let negativeItemCount = 0;
  let lowStockItemCount = 0;
  let hasCostAccess = false;
  let positiveValMicros = 0n;
  let negativeDeficitMicros = 0n;

  for (const row of balances) {
    const qty = parseDecimalToMicros(row.currentQty);
    const reorder = parseDecimalToMicros(row.reorderPointQty);

    if (qty > 0n) {
      positiveItemCount += 1;
    } else if (qty < 0n) {
      negativeItemCount += 1;
    }

    if (qty >= 0n && (qty === 0n || (reorder > 0n && qty <= reorder))) {
      lowStockItemCount += 1;
    }

    if (row.signedBookValue !== undefined) {
      hasCostAccess = true;
      const val = parseDecimalToMicros(row.signedBookValue);
      if (val > 0n) {
        positiveValMicros += val;
      } else if (val < 0n) {
        negativeDeficitMicros += -val;
      }
    }
  }

  return {
    totalItems: balances.length,
    positiveItemCount,
    negativeItemCount,
    lowStockItemCount,
    positiveStockValue: hasCostAccess ? formatMicrosTo2Dp(positiveValMicros) : null,
    negativeDeficitValue: hasCostAccess ? formatMicrosTo2Dp(negativeDeficitMicros) : null,
  };
}
