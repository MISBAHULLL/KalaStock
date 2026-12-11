"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quantizeDecimal = exports.quantityDecimalSchema = exports.QUANTITY_SCALE = exports.parseStrictDecimal = exports.isoTimestampSchema = exports.ERROR_CODES = exports.DomainException = exports.currencyDecimalSchema = exports.buildCanonicalReceiptKey = exports.REQUIRED_CSV_HEADERS = exports.MAX_CSV_ROWS = exports.MAX_CSV_BYTES = void 0;
exports.normalizeMappingKey = normalizeMappingKey;
exports.computeCsvFileHash = computeCsvFileHash;
exports.parseCsvRecords = parseCsvRecords;
exports.parseAndGroupSalesCsv = parseAndGroupSalesCsv;
exports.buildMappingLookupKey = buildMappingLookupKey;
exports.mapCsvReceiptRowsToSaleLines = mapCsvReceiptRowsToSaleLines;
const node_crypto_1 = require("node:crypto");
const contracts_1 = require("@kalastock/contracts");
Object.defineProperty(exports, "currencyDecimalSchema", { enumerable: true, get: function () { return contracts_1.currencyDecimalSchema; } });
Object.defineProperty(exports, "ERROR_CODES", { enumerable: true, get: function () { return contracts_1.ERROR_CODES; } });
Object.defineProperty(exports, "isoTimestampSchema", { enumerable: true, get: function () { return contracts_1.isoTimestampSchema; } });
Object.defineProperty(exports, "quantityDecimalSchema", { enumerable: true, get: function () { return contracts_1.quantityDecimalSchema; } });
const domain_1 = require("@kalastock/domain");
Object.defineProperty(exports, "parseStrictDecimal", { enumerable: true, get: function () { return domain_1.parseStrictDecimal; } });
Object.defineProperty(exports, "QUANTITY_SCALE", { enumerable: true, get: function () { return domain_1.QUANTITY_SCALE; } });
Object.defineProperty(exports, "quantizeDecimal", { enumerable: true, get: function () { return domain_1.quantizeDecimal; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
Object.defineProperty(exports, "DomainException", { enumerable: true, get: function () { return domain_exception_1.DomainException; } });
const sales_helpers_1 = require("../sales/sales.helpers");
Object.defineProperty(exports, "buildCanonicalReceiptKey", { enumerable: true, get: function () { return sales_helpers_1.buildCanonicalReceiptKey; } });
exports.MAX_CSV_BYTES = 10 * 1024 * 1024; // 10 MB per PRD §9 & Test Plan
exports.MAX_CSV_ROWS = 10_000; // 10,000 data rows per PRD §9 & Test Plan
exports.REQUIRED_CSV_HEADERS = [
    "external_receipt_no",
    "sold_at",
    "item_sku",
    "variant",
    "quantity",
    "unit_price",
    "discount",
];
function normalizeMappingKey(raw) {
    return raw.trim().replace(/\s+/g, " ").toUpperCase();
}
function computeCsvFileHash(csvContent) {
    return (0, node_crypto_1.createHash)("sha256").update(csvContent, "utf8").digest("hex");
}
/**
 * RFC-4180 compliant zero-dependency CSV parser:
 * - Strips UTF-8 BOM
 * - Supports CRLF & LF, quoted fields with embedded commas/newlines, and escaped `""`
 * - Enforces 10 MB byte limit and 10,000 data row limit (PRD §9, T37)
 * - Rejects unclosed quotes with 422 VALIDATION_ERROR
 */
function parseCsvRecords(csvContent, limits = {}) {
    const maxBytes = limits.maxBytes ?? exports.MAX_CSV_BYTES;
    const maxRows = limits.maxRows ?? exports.MAX_CSV_ROWS;
    if (Buffer.byteLength(csvContent, "utf8") > maxBytes) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Ukuran file CSV melebihi batas maksimal ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
    }
    const text = csvContent.startsWith("\uFEFF") ? csvContent.slice(1) : csvContent;
    const records = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i += 1;
                }
                else {
                    inQuotes = false;
                }
            }
            else {
                field += ch;
            }
            continue;
        }
        if (ch === '"') {
            if (field.length > 0) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Format CSV tidak valid: tanda kutip muncul di tengah kolom tanpa quoting.");
            }
            inQuotes = true;
        }
        else if (ch === ",") {
            row.push(field);
            field = "";
        }
        else if (ch === "\r" || ch === "\n") {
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
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Jumlah baris data CSV melebihi batas maksimal ${maxRows} baris.`);
            }
        }
        else {
            field += ch;
        }
    }
    if (inQuotes) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Format CSV tidak valid: tanda kutip ganda tidak ditutup.");
    }
    if (field.length > 0 || row.length > 0) {
        row.push(field);
        if (row.some((cell) => cell.trim().length > 0)) {
            records.push(row);
        }
    }
    if (records.length - 1 > maxRows) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Jumlah baris data CSV melebihi batas maksimal ${maxRows} baris.`);
    }
    return records;
}
function parseAndGroupSalesCsv(csvContent, limits = {}) {
    const fileHash = computeCsvFileHash(csvContent);
    const records = parseCsvRecords(csvContent, limits);
    if (records.length < 2) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "CSV minimal harus memiliki header dan 1 baris data.");
    }
    const headerRow = records[0].map((h) => h.trim().toLowerCase());
    const colIndex = new Map();
    headerRow.forEach((h, idx) => {
        if (!colIndex.has(h)) {
            colIndex.set(h, idx);
        }
    });
    const missingHeaders = exports.REQUIRED_CSV_HEADERS.filter((req) => !colIndex.has(req));
    if (missingHeaders.length > 0) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Kolom CSV wajib tidak ditemukan: ${missingHeaders.join(", ")}.`, { missingHeaders });
    }
    const rows = [];
    const validGroups = new Map();
    let invalidRowCount = 0;
    for (let i = 1; i < records.length; i += 1) {
        const cells = records[i];
        const raw = {};
        for (const header of exports.REQUIRED_CSV_HEADERS) {
            const idx = colIndex.get(header);
            raw[header] = (cells[idx] ?? "").trim();
        }
        const receiptRaw = raw["external_receipt_no"] ?? "";
        const soldAtRaw = raw["sold_at"] ?? "";
        const skuRaw = raw["item_sku"] ?? "";
        const variantRaw = raw["variant"] ?? "";
        const qtyRaw = raw["quantity"] ?? "";
        const priceRaw = raw["unit_price"] ?? "";
        const discountRaw = (raw["discount"] ?? "") === "" ? "0.00" : raw["discount"];
        const failRow = (canonicalKey, message) => {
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
        const canonicalReceiptKey = (0, sales_helpers_1.buildCanonicalReceiptKey)(receiptRaw);
        if (!contracts_1.isoTimestampSchema.safeParse(soldAtRaw).success) {
            failRow(canonicalReceiptKey, "Format sold_at tidak valid (harus ISO-8601 dengan offset).");
            continue;
        }
        if (skuRaw.length === 0) {
            failRow(canonicalReceiptKey, "item_sku wajib diisi.");
            continue;
        }
        if (!contracts_1.quantityDecimalSchema.safeParse(qtyRaw).success) {
            failRow(canonicalReceiptKey, "quantity harus angka desimal positif (> 0).");
            continue;
        }
        if (!contracts_1.currencyDecimalSchema.safeParse(priceRaw).success) {
            failRow(canonicalReceiptKey, "unit_price harus angka currency non-negatif.");
            continue;
        }
        if (!contracts_1.currencyDecimalSchema.safeParse(discountRaw).success) {
            failRow(canonicalReceiptKey, "discount harus angka currency non-negatif.");
            continue;
        }
        const lineGross = (0, domain_1.parseStrictDecimal)(qtyRaw, "quantity").times((0, domain_1.parseStrictDecimal)(priceRaw, "unit_price"));
        const lineDiscount = (0, domain_1.parseStrictDecimal)(discountRaw, "discount");
        if (lineDiscount.gt(lineGross)) {
            failRow(canonicalReceiptKey, "discount tidak boleh melebihi quantity * unit_price.");
            continue;
        }
        const parsedRow = {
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
function buildMappingLookupKey(externalItemKey, variantKey) {
    return `${normalizeMappingKey(externalItemKey)}::${variantKey.trim().length > 0 ? normalizeMappingKey(variantKey) : ""}`;
}
function mapCsvReceiptRowsToSaleLines(receiptRows, mappingByKey) {
    const unmappedRowNos = [];
    const lines = [];
    for (const row of receiptRows) {
        const key = buildMappingLookupKey(row.externalItemKey, row.variantKey);
        const mapping = mappingByKey.get(key);
        if (!mapping) {
            unmappedRowNos.push(row.rowNo);
            continue;
        }
        const scaledQty = (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(row.quantity, "quantity").times((0, domain_1.parseStrictDecimal)(mapping.qtyMultiplier, "qtyMultiplier")), domain_1.QUANTITY_SCALE);
        if (mapping.isNonStock) {
            lines.push({
                isNonStock: true,
                qtySold: scaledQty,
                unitPrice: row.unitPrice,
                discount: row.discount,
            });
        }
        else {
            lines.push({
                itemId: mapping.itemId,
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
//# sourceMappingURL=imports.helpers.js.map