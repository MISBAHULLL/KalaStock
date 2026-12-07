export const MISSING_COST_LABEL = "Biaya belum lengkap";

export interface FormatIdrOptions {
  /** Maximum fractional digits to show when non-zero (default: 2). */
  readonly maxDecimals?: number;
}

export function formatIdrFromDecimalString(
  value: string | null | undefined,
  options: FormatIdrOptions = {},
): string {
  if (value === null || value === undefined || value.trim() === "") {
    return MISSING_COST_LABEL;
  }

  const maxDecimals = options.maxDecimals ?? 2;
  const trimmed = value.trim();
  const isNegative = trimmed.startsWith("-");
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [rawInt = "0", rawFrac = ""] = unsigned.split(".");

  const cleanInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  const groupedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  const slicedFrac = maxDecimals > 0 ? rawFrac.slice(0, maxDecimals) : "";
  const hasNonZeroFrac = /[1-9]/.test(slicedFrac);

  const isZero = cleanInt === "0" && !hasNonZeroFrac;
  const sign = isNegative && !isZero ? "-" : "";

  if (hasNonZeroFrac) {
    const paddedFrac = slicedFrac.padEnd(maxDecimals, "0");
    return `${sign}Rp${groupedInt},${paddedFrac}`;
  }

  return `${sign}Rp${groupedInt}`;
}

/**
 * Formats a decimal quantity string with unit (e.g., "1250.500000", "ml" -> "1.250,5 ml").
 */
export function formatQuantityWithUnit(
  value: string | null | undefined,
  unit: string,
): string {
  if (value === null || value === undefined || value.trim() === "") {
    return `- ${unit}`.trim();
  }
  const trimmed = value.trim();
  const isNeg = trimmed.startsWith("-");
  const unsigned = isNeg ? trimmed.slice(1) : trimmed;
  const [rawInt = "0", rawFrac = ""] = unsigned.split(".");
  const cleanInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  const groupedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const trimmedFrac = rawFrac.replace(/0+$/, "");
  const isZero = cleanInt === "0" && trimmedFrac.length === 0;
  const sign = isNeg && !isZero ? "-" : "";
  const formatted = trimmedFrac.length > 0 ? `${sign}${groupedInt},${trimmedFrac}` : `${sign}${groupedInt}`;
  return unit ? `${formatted} ${unit}` : formatted;
}
