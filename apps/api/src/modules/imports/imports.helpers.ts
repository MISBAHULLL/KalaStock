import { createHash } from "node:crypto";
import {
  currencyDecimalSchema,
  ERROR_CODES,
  isoTimestampSchema,
  quantityDecimalSchema,
  type SalesOrderLineInput,
} from "@kalastock/contracts";
import { parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import { buildCanonicalReceiptKey } from "../sales/sales.helpers";

export const MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB per PRD §9 & Test Plan
export const MAX_CSV_ROWS = 10_000; // 10,000 data rows per PRD §9 & Test Plan

export const REQUIRED_CSV_HEADERS = [
  "external_receipt_no",
  "sold_at",
  "item_sku",
  "variant",
  "quantity",
  "unit_price",
  "discount",
] as const;

export interface ParsedCsvSalesRow {
  readonly rowNo: number;
  readonly externalReceiptNo: string;
  readonly canonicalReceiptKey: string;
  readonly soldAt: string;
  readonly externalItemKey: string;
  readonly variantKey: string;
  readonly quantity: string;
  readonly unitPrice: string;
  readonly discount: string;
}

export interface StagedCsvRowOutcome {
  readonly rowNo: number;
  readonly canonicalReceiptKey: string | null;
  readonly valid: boolean;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly parsed: ParsedCsvSalesRow | null;
  readonly raw: Readonly<Record<string, string>>;
}

export interface ParsedCsvImportBatch {
  readonly fileHash: string;
  readonly rows: readonly StagedCsvRowOutcome[];
  readonly validGroupsByReceipt: ReadonlyMap<string, readonly ParsedCsvSalesRow[]>;
  readonly invalidRowCount: number;
}

export function normalizeMappingKey(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toUpperCase();
}

export function computeCsvFileHash(csvContent: string): string {
  return createHash("sha256").update(csvContent, "utf8").digest("hex");
}

/**
 * RFC-4180 compliant zero-dependency CSV parser:
 * - Strips UTF-8 BOM
 * - Supports CRLF & LF, quoted fields with embedded commas/newlines, and escaped `""`
 * - Enforces 10 MB byte limit and 10,000 data row limit (PRD §9, T37)
 * - Rejects unclosed quotes with 422 VALIDATION_ERROR
 */
export function parseCsvRecords(
  csvContent: string,
  limits: { readonly maxBytes?: number; readonly maxRows?: number } = {},
): string[][] {
  const maxBytes = limits.maxBytes ?? MAX_CSV_BYTES;
  const maxRows = limits.maxRows ?? MAX_CSV_ROWS;

  if (Buffer.byteLength(csvContent, "utf8") > maxBytes) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      `Ukuran file CSV melebihi batas maksimal ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
    );
  }

  const text = csvContent.startsWith("\uFEFF") ? csvContent.slice(1) : csvContent;
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (field.length > 0) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Format CSV tidak valid: tanda kutip muncul di tengah kolom tanpa quoting.",
        );
      }
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      if (row.some((cell) => cell.trim().length > 0)) {
        records.push(row);
      }
      row = [];
      field = "";
      if (records.length - 1 > maxRows) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          `Jumlah baris data CSV melebihi batas maksimal ${maxRows} baris.`,
        );
      }
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Format CSV tidak valid: tanda kutip ganda tidak ditutup.",
    );
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim().length > 0)) {
      records.push(row);
    }
  }

  if (records.length - 1 > maxRows) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      `Jumlah baris data CSV melebihi batas maksimal ${maxRows} baris.`,
    );
  }

  return records;
}

export function parseAndGroupSalesCsv(
  csvContent: string,
  limits: { readonly maxBytes?: number; readonly maxRows?: number } = {},
): ParsedCsvImportBatch {
  const fileHash = computeCsvFileHash(csvContent);
  const records = parseCsvRecords(csvContent, limits);

  if (records.length < 2) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "CSV minimal harus memiliki header dan 1 baris data.",
    );
  }

  const headerRow = records[0]!.map((h) => h.trim().toLowerCase());
  const colIndex = new Map<string, number>();
  headerRow.forEach((h, idx) => {
    if (!colIndex.has(h)) {
      colIndex.set(h, idx);
    }
  });

  const missingHeaders = REQUIRED_CSV_HEADERS.filter((req) => !colIndex.has(req));
  if (missingHeaders.length > 0) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      `Kolom CSV wajib tidak ditemukan: ${missingHeaders.join(", ")}.`,
      { missingHeaders },
    );
  }

  const rows: StagedCsvRowOutcome[] = [];
  const validGroups = new Map<string, ParsedCsvSalesRow[]>();
  let invalidRowCount = 0;

  for (let i = 1; i < records.length; i += 1) {
    const cells = records[i]!;
    const raw: Record<string, string> = {};
    for (const header of REQUIRED_CSV_HEADERS) {
      const idx = colIndex.get(header)!;
      raw[header] = (cells[idx] ?? "").trim();
    }

    const receiptRaw = raw["external_receipt_no"] ?? "";
    const soldAtRaw = raw["sold_at"] ?? "";
    const skuRaw = raw["item_sku"] ?? "";
    const variantRaw = raw["variant"] ?? "";
    const qtyRaw = raw["quantity"] ?? "";
    const priceRaw = raw["unit_price"] ?? "";
    const discountRaw = (raw["discount"] ?? "") === "" ? "0.00" : raw["discount"]!;

    const failRow = (canonicalKey: string | null, message: string) => {
      invalidRowCount += 1;
      rows.push({
        rowNo: i,
        canonicalReceiptKey: canonicalKey,
        valid: false,
        errorCode: "INVALID_ROW",
        errorMessage: message,
        parsed: null,
        raw,
      });
    };

    if (receiptRaw.length === 0) {
      failRow(null, "external_receipt_no wajib diisi.");
      continue;
    }

    const canonicalReceiptKey = buildCanonicalReceiptKey(receiptRaw);

    if (!isoTimestampSchema.safeParse(soldAtRaw).success) {
      failRow(canonicalReceiptKey, "Format sold_at tidak valid (harus ISO-8601 dengan offset).");
      continue;
    }
    if (skuRaw.length === 0) {
      failRow(canonicalReceiptKey, "item_sku wajib diisi.");
      continue;
    }
    if (!quantityDecimalSchema.safeParse(qtyRaw).success) {
      failRow(canonicalReceiptKey, "quantity harus angka desimal positif (> 0).");
      continue;
    }
    if (!currencyDecimalSchema.safeParse(priceRaw).success) {
      failRow(canonicalReceiptKey, "unit_price harus angka currency non-negatif.");
      continue;
    }
    if (!currencyDecimalSchema.safeParse(discountRaw).success) {
      failRow(canonicalReceiptKey, "discount harus angka currency non-negatif.");
      continue;
    }

    const lineGross = parseStrictDecimal(qtyRaw, "quantity").times(
      parseStrictDecimal(priceRaw, "unit_price"),
    );
    const lineDiscount = parseStrictDecimal(discountRaw, "discount");
    if (lineDiscount.gt(lineGross)) {
      failRow(canonicalReceiptKey, "discount tidak boleh melebihi quantity * unit_price.");
      continue;
    }

    const parsedRow: ParsedCsvSalesRow = {
      rowNo: i,
      externalReceiptNo: receiptRaw,
      canonicalReceiptKey,
      soldAt: soldAtRaw,
      externalItemKey: normalizeMappingKey(skuRaw),
      variantKey: variantRaw.length > 0 ? normalizeMappingKey(variantRaw) : "",
      quantity: qtyRaw,
      unitPrice: priceRaw,
      discount: discountRaw,
    };

    rows.push({
      rowNo: i,
      canonicalReceiptKey,
      valid: true,
      errorCode: null,
      errorMessage: null,
      parsed: parsedRow,
      raw,
    });

    const group = validGroups.get(canonicalReceiptKey) ?? [];
    group.push(parsedRow);
    validGroups.set(canonicalReceiptKey, group);
  }

  return {
    fileHash,
    rows,
    validGroupsByReceipt: validGroups,
    invalidRowCount,
  };
}

export interface PosMenuMappingEntry {
  readonly itemId: string | null;
  readonly isNonStock: boolean;
  readonly qtyMultiplier: string;
}

export type MapCsvReceiptResult =
  | { readonly ok: true; readonly lines: readonly SalesOrderLineInput[] }
  | { readonly ok: false; readonly unmappedRowNos: readonly number[] };

export function buildMappingLookupKey(externalItemKey: string, variantKey: string): string {
  return `${normalizeMappingKey(externalItemKey)}::${
    variantKey.trim().length > 0 ? normalizeMappingKey(variantKey) : ""
  }`;
}

export function mapCsvReceiptRowsToSaleLines(
  receiptRows: readonly ParsedCsvSalesRow[],
  mappingByKey: ReadonlyMap<string, PosMenuMappingEntry>,
): MapCsvReceiptResult {
  const unmappedRowNos: number[] = [];
  const lines: SalesOrderLineInput[] = [];

  for (const row of receiptRows) {
    const key = buildMappingLookupKey(row.externalItemKey, row.variantKey);
    const mapping = mappingByKey.get(key);
    if (!mapping) {
      unmappedRowNos.push(row.rowNo);
      continue;
    }

    const scaledQty = quantizeDecimal(
      parseStrictDecimal(row.quantity, "quantity").times(
        parseStrictDecimal(mapping.qtyMultiplier, "qtyMultiplier"),
      ),
      QUANTITY_SCALE,
    );

    if (mapping.isNonStock) {
      lines.push({
        isNonStock: true,
        qtySold: scaledQty,
        unitPrice: row.unitPrice,
        discount: row.discount,
      });
    } else {
      lines.push({
        itemId: mapping.itemId!,
        isNonStock: false,
        qtySold: scaledQty,
        unitPrice: row.unitPrice,
        discount: row.discount,
      });
    }
  }

  if (unmappedRowNos.length > 0) {
    return { ok: false, unmappedRowNos };
  }

  return { ok: true, lines };
}

export {
  buildCanonicalReceiptKey,
  currencyDecimalSchema,
  DomainException,
  ERROR_CODES,
  isoTimestampSchema,
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantityDecimalSchema,
  quantizeDecimal,
};
