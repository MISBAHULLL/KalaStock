export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export function parseHexRgb(hex: string): RgbColor {
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid 6-digit hex color: ${hex}`);
  }
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function linearizeChannel(channel255: number): number {
  const sRgb = channel255 / 255;
  return sRgb <= 0.04045 ? sRgb / 12.92 : ((sRgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Computes WCAG 2.2 relative luminance (0.0 black .. 1.0 white) for a 6-digit hex color.
 */
export function computeRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

export function computeContrastRatio(
  fgHex: string,
  bgHex: string): number {
    const lumfg = computeRelativeLuminance(fgHex);
    const lumbg = computeRelativeLuminance(bgHex);
    const lighter = Math.max(lumfg, lumbg);
    const darker = Math.min(lumfg, lumbg);
    const ratio = (lighter + 0.05) / (darker + 0.05);
    return Math.round(ratio * 100)/100;
  }

/**
 * Checks whether a foreground/background hex pair passes WCAG 2.2 AA
 * (>= 4.5:1 for normal text, >= 3.0:1 for large text / UI components).
 */
export function meetsWcagAA(
  fgHex: string,
  bgHex: string,
  largeText: boolean = false,
): boolean {
  const threshold = largeText ? 3.0 : 4.5;
  return computeContrastRatio(fgHex, bgHex) >= threshold;
}
