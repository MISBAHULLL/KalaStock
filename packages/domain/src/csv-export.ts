export type CsvCellValue = string | number | boolean | null | undefined;

const SAFE_NEGATIVE_DECIMAL_PATTERN = /^-(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/;

export function sanitizeCsvCell(value: CsvCellValue): string {
  if (value === null || value === undefined) {
    return "";
  }

  const str = String(value);
  if (str.length === 0) {
    return "";
  }

  const first = str[0];
  const isFormulaTrigger =
    first === "=" ||
    first === "+" ||
    first === "@" ||
    first === "\t" ||
    first === "\r" ||
    (first === "-" && !SAFE_NEGATIVE_DECIMAL_PATTERN.test(str));

  const safe = isFormulaTrigger ? `'${str}` : str;

  if (/[,"\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}

/**
 * Serializes headers and rows into a formula-safe RFC-4180 CSV string with `\r\n` line endings.
 */
export function serializeFormulaSafeCsv(
  headers: readonly string[],
  rows: readonly (readonly CsvCellValue[])[],
): string {
  const lines: string[] = [headers.map((h) => sanitizeCsvCell(h)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => sanitizeCsvCell(cell)).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}
