import { currencyDecimalSchema, ERROR_CODES, isoTimestampSchema, quantityDecimalSchema, type SalesOrderLineInput } from "@kalastock/contracts";
import { parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import { buildCanonicalReceiptKey } from "../sales/sales.helpers";
export declare const MAX_CSV_BYTES: number;
export declare const MAX_CSV_ROWS = 10000;
export declare const REQUIRED_CSV_HEADERS: readonly ["external_receipt_no", "sold_at", "item_sku", "variant", "quantity", "unit_price", "discount"];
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
export declare function normalizeMappingKey(raw: string): string;
export declare function computeCsvFileHash(csvContent: string): string;
/**
 * RFC-4180 compliant zero-dependency CSV parser:
 * - Strips UTF-8 BOM
 * - Supports CRLF & LF, quoted fields with embedded commas/newlines, and escaped `""`
 * - Enforces 10 MB byte limit and 10,000 data row limit (PRD §9, T37)
 * - Rejects unclosed quotes with 422 VALIDATION_ERROR
 */
export declare function parseCsvRecords(csvContent: string, limits?: {
    readonly maxBytes?: number;
    readonly maxRows?: number;
}): string[][];
export declare function parseAndGroupSalesCsv(csvContent: string, limits?: {
    readonly maxBytes?: number;
    readonly maxRows?: number;
}): ParsedCsvImportBatch;
export interface PosMenuMappingEntry {
    readonly itemId: string | null;
    readonly isNonStock: boolean;
    readonly qtyMultiplier: string;
}
export type MapCsvReceiptResult = {
    readonly ok: true;
    readonly lines: readonly SalesOrderLineInput[];
} | {
    readonly ok: false;
    readonly unmappedRowNos: readonly number[];
};
export declare function buildMappingLookupKey(externalItemKey: string, variantKey: string): string;
export declare function mapCsvReceiptRowsToSaleLines(receiptRows: readonly ParsedCsvSalesRow[], mappingByKey: ReadonlyMap<string, PosMenuMappingEntry>): MapCsvReceiptResult;
export { buildCanonicalReceiptKey, currencyDecimalSchema, DomainException, ERROR_CODES, isoTimestampSchema, parseStrictDecimal, QUANTITY_SCALE, quantityDecimalSchema, quantizeDecimal, };
//# sourceMappingURL=imports.helpers.d.ts.map