"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImportsService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const sales_service_1 = require("../sales/sales.service");
const imports_helpers_1 = require("./imports.helpers");
let ImportsService = class ImportsService {
    prisma;
    salesService;
    constructor(prisma, salesService) {
        this.prisma = prisma;
        this.salesService = salesService;
    }
    async upsertPosMenuMapping(tenant, input) {
        const sourceSystem = input.sourceSystem.trim().toUpperCase();
        const externalItemKey = (0, imports_helpers_1.normalizeMappingKey)(input.externalItemKey);
        const variantKey = input.variantKey.trim().length > 0 ? (0, imports_helpers_1.normalizeMappingKey)(input.variantKey) : "";
        const itemId = input.isNonStock ? null : BigInt(input.itemId);
        const row = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            if (itemId !== null) {
                const item = await tx.item.findUnique({
                    where: { id: itemId },
                    select: { id: true, isActive: true },
                });
                if (!item || !item.isActive) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Item target mapping harus valid dan aktif.");
                }
            }
            return tx.posMenuMapping.upsert({
                where: {
                    outletId_sourceSystem_externalItemKey_variantKey: {
                        outletId: tenant.outletId,
                        sourceSystem,
                        externalItemKey,
                        variantKey,
                    },
                },
                update: {
                    itemId,
                    isNonStock: input.isNonStock,
                    qtyMultiplier: input.qtyMultiplier,
                },
                create: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    sourceSystem,
                    externalItemKey,
                    variantKey,
                    itemId,
                    isNonStock: input.isNonStock,
                    qtyMultiplier: input.qtyMultiplier,
                },
            });
        });
        return {
            id: row.id.toString(),
            sourceSystem: row.sourceSystem,
            externalItemKey: row.externalItemKey,
            variantKey: row.variantKey,
            itemId: row.itemId ? row.itemId.toString() : null,
            isNonStock: row.isNonStock,
            qtyMultiplier: row.qtyMultiplier.toFixed(6),
        };
    }
    async listPosMenuMappings(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.posMenuMapping.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ sourceSystem: "asc" }, { externalItemKey: "asc" }, { variantKey: "asc" }],
        }));
        return rows.map((row) => ({
            id: row.id.toString(),
            sourceSystem: row.sourceSystem,
            externalItemKey: row.externalItemKey,
            variantKey: row.variantKey,
            itemId: row.itemId ? row.itemId.toString() : null,
            isNonStock: row.isNonStock,
            qtyMultiplier: row.qtyMultiplier.toFixed(6),
        }));
    }
    /**
     * Parses, validates, and stages a CSV file into `import_batches` + `import_rows` (T37).
     */
    async stageCsvImport(tenant, input) {
        const sourceSystem = input.sourceSystem.trim().toUpperCase();
        const parsedBatch = (0, imports_helpers_1.parseAndGroupSalesCsv)(input.csvContent);
        const uniqueReceiptKeys = new Set();
        for (const r of parsedBatch.rows) {
            if (r.canonicalReceiptKey) {
                uniqueReceiptKeys.add(r.canonicalReceiptKey);
            }
        }
        const initialResult = {
            totalRows: parsedBatch.rows.length,
            validRows: parsedBatch.rows.length - parsedBatch.invalidRowCount,
            invalidRows: parsedBatch.invalidRowCount,
            totalReceipts: uniqueReceiptKeys.size,
            postedReceipts: 0,
            duplicateReceipts: 0,
            conflictReceipts: 0,
            unmappedReceipts: 0,
            invalidReceipts: 0,
            failedReceipts: 0,
        };
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const batch = await tx.importBatch.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    sourceSystem,
                    fileHash: parsedBatch.fileHash,
                    status: "STAGED",
                    result: initialResult,
                },
            });
            await tx.importRow.createMany({
                data: parsedBatch.rows.map((r) => ({
                    organizationId: tenant.organizationId,
                    importBatchId: batch.id,
                    rowNo: r.rowNo,
                    canonicalReceiptKey: r.canonicalReceiptKey,
                    normalizedData: {
                        raw: r.raw,
                        parsed: r.parsed,
                        errorMessage: r.errorMessage,
                    },
                    status: r.valid ? "STAGED" : "INVALID",
                    errorCode: r.errorCode,
                })),
            });
            return tx.importBatch.findUniqueOrThrow({
                where: { id: batch.id },
                include: { rows: { orderBy: { rowNo: "asc" } } },
            });
        });
        return this.toView(created);
    }
    /**
     * Processes (or resumes after crash / after adding missing menu mappings) a staged CSV batch
     * receipt-by-receipt through `SalesService.postManualSale` (T17, T18, T37, T45).
     */
    async processImportBatch(tenant, batchId, options) {
        const loaded = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const batch = await tx.importBatch.findUnique({
                where: { id: batchId },
                include: { rows: { orderBy: { rowNo: "asc" } } },
            });
            if (!batch || batch.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Batch impor CSV tidak ditemukan.");
            }
            const mappings = await tx.posMenuMapping.findMany({
                where: { outletId: tenant.outletId, sourceSystem: batch.sourceSystem },
            });
            await tx.importBatch.update({
                where: { id: batchId },
                data: { status: "PROCESSING" },
            });
            return { batch, mappings };
        });
        const mappingByKey = new Map();
        for (const m of loaded.mappings) {
            mappingByKey.set((0, imports_helpers_1.buildMappingLookupKey)(m.externalItemKey, m.variantKey), {
                itemId: m.itemId ? m.itemId.toString() : null,
                isNonStock: m.isNonStock,
                qtyMultiplier: m.qtyMultiplier.toFixed(6),
            });
        }
        // Group rows by canonicalReceiptKey preserving deterministic appearance order
        const rowsByReceipt = new Map();
        let orphanInvalidRows = 0;
        for (const row of loaded.batch.rows) {
            if (!row.canonicalReceiptKey) {
                orphanInvalidRows += 1;
                continue;
            }
            const list = rowsByReceipt.get(row.canonicalReceiptKey) ?? [];
            list.push(row);
            rowsByReceipt.set(row.canonicalReceiptKey, list);
        }
        let postedReceipts = 0;
        let duplicateReceipts = 0;
        let conflictReceipts = 0;
        let unmappedReceipts = 0;
        let invalidReceipts = 0;
        let failedReceipts = 0;
        let processedInThisRun = 0;
        for (const [receiptKey, receiptRows] of rowsByReceipt.entries()) {
            // Crash-resume idempotency (T37): already finalized receipts are skipped safely
            if (receiptRows.every((r) => r.status === "POSTED")) {
                postedReceipts += 1;
                continue;
            }
            if (receiptRows.every((r) => r.status === "DUPLICATE")) {
                duplicateReceipts += 1;
                continue;
            }
            // If ANY row in this receipt failed validation, hold entire receipt as INVALID
            if (receiptRows.some((r) => r.status === "INVALID")) {
                invalidReceipts += 1;
                await this.updateRowStatuses(tenant, receiptRows.filter((r) => r.status !== "INVALID").map((r) => r.id), "INVALID", "RECEIPT_HAS_INVALID_ROW");
                continue;
            }
            const parsedRows = receiptRows.map((r) => r.normalizedData.parsed);
            // Verify consistent soldAt across lines of the same receipt (use earliest valid timestamp if same)
            const firstRow = parsedRows[0];
            const mappingResult = (0, imports_helpers_1.mapCsvReceiptRowsToSaleLines)(parsedRows, mappingByKey);
            if (!mappingResult.ok) {
                unmappedReceipts += 1;
                const unmappedSet = new Set(mappingResult.unmappedRowNos);
                const unmappedIds = receiptRows.filter((r) => unmappedSet.has(r.rowNo)).map((r) => r.id);
                const heldIds = receiptRows.filter((r) => !unmappedSet.has(r.rowNo)).map((r) => r.id);
                await this.updateRowStatuses(tenant, unmappedIds, "UNMAPPED", "UNMAPPED_MENU");
                await this.updateRowStatuses(tenant, heldIds, "HELD_UNMAPPED", "RECEIPT_HAS_UNMAPPED_MENU");
                continue;
            }
            const deterministicKey = `csv:${loaded.batch.sourceSystem}:${tenant.outletId.toString()}:${receiptKey}:${batchId.toString()}`;
            try {
                const res = await this.salesService.postManualSale(tenant, deterministicKey, {
                    externalReceiptNo: firstRow.externalReceiptNo,
                    sourceSystem: "POS_CSV",
                    soldAt: firstRow.soldAt,
                    items: [...mappingResult.lines],
                });
                const nextRowStatus = res.idempotentReplay ? "DUPLICATE" : "POSTED";
                await this.updateRowStatuses(tenant, receiptRows.map((r) => r.id), nextRowStatus, null);
                if (res.idempotentReplay) {
                    duplicateReceipts += 1;
                }
                else {
                    postedReceipts += 1;
                }
            }
            catch (err) {
                if (err instanceof domain_exception_1.DomainException && err.code === contracts_1.ERROR_CODES.RECEIPT_CONFLICT) {
                    conflictReceipts += 1;
                    await this.updateRowStatuses(tenant, receiptRows.map((r) => r.id), "CONFLICT", contracts_1.ERROR_CODES.RECEIPT_CONFLICT);
                }
                else {
                    failedReceipts += 1;
                    const code = err instanceof domain_exception_1.DomainException ? err.code : contracts_1.ERROR_CODES.INTERNAL_ERROR;
                    await this.updateRowStatuses(tenant, receiptRows.map((r) => r.id), "FAILED", code);
                }
            }
            processedInThisRun += 1;
            if (options?.afterReceiptProcessedHook) {
                await options.afterReceiptProcessedHook(receiptKey, processedInThisRun);
            }
        }
        const totalInvalidRows = loaded.batch.rows.filter((r) => r.status === "INVALID").length;
        const summary = {
            totalRows: loaded.batch.rows.length,
            validRows: loaded.batch.rows.length - totalInvalidRows,
            invalidRows: totalInvalidRows,
            totalReceipts: rowsByReceipt.size,
            postedReceipts,
            duplicateReceipts,
            conflictReceipts,
            unmappedReceipts,
            invalidReceipts,
            failedReceipts,
        };
        const hasIssues = conflictReceipts > 0 ||
            unmappedReceipts > 0 ||
            invalidReceipts > 0 ||
            failedReceipts > 0 ||
            orphanInvalidRows > 0;
        const finalBatch = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.importBatch.update({
            where: { id: batchId },
            data: {
                status: hasIssues ? "COMPLETED_WITH_ERRORS" : "COMPLETED",
                result: summary,
            },
            include: { rows: { orderBy: { rowNo: "asc" } } },
        }));
        return this.toView(finalBatch);
    }
    async getImportBatch(tenant, batchId) {
        const batch = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.importBatch.findUnique({
            where: { id: batchId },
            include: { rows: { orderBy: { rowNo: "asc" } } },
        }));
        if (!batch || batch.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Batch impor CSV tidak ditemukan.");
        }
        return this.toView(batch);
    }
    async updateRowStatuses(tenant, rowIds, status, errorCode) {
        if (rowIds.length === 0)
            return;
        await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.importRow.updateMany({
            where: { id: { in: [...rowIds] } },
            data: { status, errorCode },
        }));
    }
    toView(batch) {
        return {
            id: batch.id.toString(),
            sourceSystem: batch.sourceSystem,
            fileHash: batch.fileHash,
            status: batch.status,
            result: batch.result,
            createdAt: batch.createdAt.toISOString(),
            rows: batch.rows.map((r) => ({
                id: r.id.toString(),
                rowNo: r.rowNo,
                canonicalReceiptKey: r.canonicalReceiptKey,
                status: r.status,
                errorCode: r.errorCode,
            })),
        };
    }
};
exports.ImportsService = ImportsService;
exports.ImportsService = ImportsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        sales_service_1.SalesService])
], ImportsService);
//# sourceMappingURL=imports.service.js.map