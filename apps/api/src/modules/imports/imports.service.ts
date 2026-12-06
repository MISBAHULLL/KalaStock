import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  ERROR_CODES,
  type StageCsvImportRequest,
  type UpsertPosMenuMappingRequest,
} from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import { SalesService } from "../sales/sales.service";
import {
  buildMappingLookupKey,
  mapCsvReceiptRowsToSaleLines,
  normalizeMappingKey,
  parseAndGroupSalesCsv,
  type ParsedCsvSalesRow,
  type PosMenuMappingEntry,
} from "./imports.helpers";

export interface PosMenuMappingView {
  readonly id: string;
  readonly sourceSystem: string;
  readonly externalItemKey: string;
  readonly variantKey: string;
  readonly itemId: string | null;
  readonly isNonStock: boolean;
  readonly qtyMultiplier: string;
}

export interface ImportBatchResultSummary {
  readonly totalRows: number;
  readonly validRows: number;
  readonly invalidRows: number;
  readonly totalReceipts: number;
  readonly postedReceipts: number;
  readonly duplicateReceipts: number;
  readonly conflictReceipts: number;
  readonly unmappedReceipts: number;
  readonly invalidReceipts: number;
  readonly failedReceipts: number;
}

export interface ImportRowView {
  readonly id: string;
  readonly rowNo: number;
  readonly canonicalReceiptKey: string | null;
  readonly status: string;
  readonly errorCode: string | null;
}

export interface ImportBatchView {
  readonly id: string;
  readonly sourceSystem: string;
  readonly fileHash: string;
  readonly status: string;
  readonly result: ImportBatchResultSummary;
  readonly createdAt: string;
  readonly rows: readonly ImportRowView[];
}

interface StoredNormalizedRowPayload {
  readonly raw: Record<string, string>;
  readonly parsed: ParsedCsvSalesRow | null;
  readonly errorMessage: string | null;
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salesService: SalesService,
  ) {}

  async upsertPosMenuMapping(
    tenant: TenantContext,
    input: UpsertPosMenuMappingRequest,
  ): Promise<PosMenuMappingView> {
    const sourceSystem = input.sourceSystem.trim().toUpperCase();
    const externalItemKey = normalizeMappingKey(input.externalItemKey);
    const variantKey = input.variantKey.trim().length > 0 ? normalizeMappingKey(input.variantKey) : "";
    const itemId = input.isNonStock ? null : BigInt(input.itemId!);

    const row = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      if (itemId !== null) {
        const item = await tx.item.findUnique({
          where: { id: itemId },
          select: { id: true, isActive: true },
        });
        if (!item || !item.isActive) {
          throw new DomainException(
            ERROR_CODES.VALIDATION_ERROR,
            "Item target mapping harus valid dan aktif.",
          );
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

  async listPosMenuMappings(tenant: TenantContext): Promise<readonly PosMenuMappingView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.posMenuMapping.findMany({
        where: { outletId: tenant.outletId },
        orderBy: [{ sourceSystem: "asc" }, { externalItemKey: "asc" }, { variantKey: "asc" }],
      }),
    );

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
  async stageCsvImport(
    tenant: TenantContext,
    input: StageCsvImportRequest,
  ): Promise<ImportBatchView> {
    const sourceSystem = input.sourceSystem.trim().toUpperCase();
    const parsedBatch = parseAndGroupSalesCsv(input.csvContent);

    const uniqueReceiptKeys = new Set<string>();
    for (const r of parsedBatch.rows) {
      if (r.canonicalReceiptKey) {
        uniqueReceiptKeys.add(r.canonicalReceiptKey);
      }
    }

    const initialResult: ImportBatchResultSummary = {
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

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const batch = await tx.importBatch.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          sourceSystem,
          fileHash: parsedBatch.fileHash,
          status: "STAGED",
          result: initialResult as unknown as Prisma.InputJsonValue,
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
          } as unknown as Prisma.InputJsonValue,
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
  async processImportBatch(
    tenant: TenantContext,
    batchId: bigint,
    options?: {
      readonly afterReceiptProcessedHook?: (
        canonicalReceiptKey: string,
        processedCount: number,
      ) => Promise<void>;
    },
  ): Promise<ImportBatchView> {
    const loaded = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const batch = await tx.importBatch.findUnique({
        where: { id: batchId },
        include: { rows: { orderBy: { rowNo: "asc" } } },
      });
      if (!batch || batch.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Batch impor CSV tidak ditemukan.");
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

    const mappingByKey = new Map<string, PosMenuMappingEntry>();
    for (const m of loaded.mappings) {
      mappingByKey.set(buildMappingLookupKey(m.externalItemKey, m.variantKey), {
        itemId: m.itemId ? m.itemId.toString() : null,
        isNonStock: m.isNonStock,
        qtyMultiplier: m.qtyMultiplier.toFixed(6),
      });
    }

    // Group rows by canonicalReceiptKey preserving deterministic appearance order
    const rowsByReceipt = new Map<string, typeof loaded.batch.rows>();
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
        await this.updateRowStatuses(
          tenant,
          receiptRows.filter((r) => r.status !== "INVALID").map((r) => r.id),
          "INVALID",
          "RECEIPT_HAS_INVALID_ROW",
        );
        continue;
      }

      const parsedRows: ParsedCsvSalesRow[] = receiptRows.map(
        (r) => (r.normalizedData as unknown as StoredNormalizedRowPayload).parsed!,
      );

      // Verify consistent soldAt across lines of the same receipt (use earliest valid timestamp if same)
      const firstRow = parsedRows[0]!;
      const mappingResult = mapCsvReceiptRowsToSaleLines(parsedRows, mappingByKey);

      if (!mappingResult.ok) {
        unmappedReceipts += 1;
        const unmappedSet = new Set<number>(mappingResult.unmappedRowNos);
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
        await this.updateRowStatuses(
          tenant,
          receiptRows.map((r) => r.id),
          nextRowStatus,
          null,
        );

        if (res.idempotentReplay) {
          duplicateReceipts += 1;
        } else {
          postedReceipts += 1;
        }
      } catch (err) {
        if (err instanceof DomainException && err.code === ERROR_CODES.RECEIPT_CONFLICT) {
          conflictReceipts += 1;
          await this.updateRowStatuses(
            tenant,
            receiptRows.map((r) => r.id),
            "CONFLICT",
            ERROR_CODES.RECEIPT_CONFLICT,
          );
        } else {
          failedReceipts += 1;
          const code = err instanceof DomainException ? err.code : ERROR_CODES.INTERNAL_ERROR;
          await this.updateRowStatuses(
            tenant,
            receiptRows.map((r) => r.id),
            "FAILED",
            code,
          );
        }
      }

      processedInThisRun += 1;
      if (options?.afterReceiptProcessedHook) {
        await options.afterReceiptProcessedHook(receiptKey, processedInThisRun);
      }
    }

    const totalInvalidRows = loaded.batch.rows.filter((r) => r.status === "INVALID").length;
    const summary: ImportBatchResultSummary = {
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

    const hasIssues =
      conflictReceipts > 0 ||
      unmappedReceipts > 0 ||
      invalidReceipts > 0 ||
      failedReceipts > 0 ||
      orphanInvalidRows > 0;

    const finalBatch = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.importBatch.update({
        where: { id: batchId },
        data: {
          status: hasIssues ? "COMPLETED_WITH_ERRORS" : "COMPLETED",
          result: summary as unknown as Prisma.InputJsonValue,
        },
        include: { rows: { orderBy: { rowNo: "asc" } } },
      }),
    );

    return this.toView(finalBatch);
  }

  async getImportBatch(tenant: TenantContext, batchId: bigint): Promise<ImportBatchView> {
    const batch = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.importBatch.findUnique({
        where: { id: batchId },
        include: { rows: { orderBy: { rowNo: "asc" } } },
      }),
    );
    if (!batch || batch.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Batch impor CSV tidak ditemukan.");
    }
    return this.toView(batch);
  }

  private async updateRowStatuses(
    tenant: TenantContext,
    rowIds: readonly bigint[],
    status: string,
    errorCode: string | null,
  ): Promise<void> {
    if (rowIds.length === 0) return;
    await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.importRow.updateMany({
        where: { id: { in: [...rowIds] } },
        data: { status, errorCode },
      }),
    );
  }

  private toView(batch: {
    id: bigint;
    sourceSystem: string;
    fileHash: string;
    status: string;
    result: Prisma.JsonValue;
    createdAt: Date;
    rows: {
      id: bigint;
      rowNo: number;
      canonicalReceiptKey: string | null;
      status: string;
      errorCode: string | null;
    }[];
  }): ImportBatchView {
    return {
      id: batch.id.toString(),
      sourceSystem: batch.sourceSystem,
      fileHash: batch.fileHash,
      status: batch.status,
      result: batch.result as unknown as ImportBatchResultSummary,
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
}
