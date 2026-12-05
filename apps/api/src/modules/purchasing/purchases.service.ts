import { Injectable } from "@nestjs/common";
import { ERROR_CODES, type CreatePurchaseDraftRequest } from "@kalastock/contracts";
import type { BaseUnit } from "@kalastock/domain";
import { redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import {
  buildPurchaseDraftLines,
  type StockedItemMeta,
  type UnitConversionMeta,
} from "./purchasing.helpers";

export interface PurchaseWarning {
  readonly code: string;
  readonly message: string;
}

export interface PurchaseView {
  readonly id: string;
  readonly supplierId: string | null;
  readonly supplierName: string | null;
  readonly invoiceNo: string | null;
  readonly receivedAt: string;
  readonly status: string;
  readonly inventoryTransactionId: string | null;
  readonly items: readonly Record<string, unknown>[];
  readonly warnings: readonly PurchaseWarning[];
}

export interface PostPurchaseReceiptResult {
  readonly purchaseId: string;
  readonly status: "POSTED";
  readonly posting: PostInventoryResult;
}

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
  ) {}

  async createDraft(
    tenant: TenantContext,
    input: CreatePurchaseDraftRequest,
  ): Promise<PurchaseView> {
    const itemIds = Array.from(new Set(input.lines.map((l) => BigInt(l.itemId))));
    const convIds = Array.from(
      new Set(
        input.lines
          .map((l) => l.unitConversionId)
          .filter((id): id is string => typeof id === "string" && id.length > 0)
          .map((id) => BigInt(id)),
      ),
    );

    const { created, warnings } = await withTenantContext(
      this.prisma,
      tenant.organizationId,
      async (tx) => {
        let resolvedSupplierName = input.supplierName ?? null;
        const supplierId = input.supplierId ? BigInt(input.supplierId) : null;

        if (supplierId !== null) {
          const supplier = await tx.supplier.findUnique({
            where: { id: supplierId },
            select: { id: true, name: true },
          });
          if (!supplier) {
            throw new DomainException(ERROR_CODES.NOT_FOUND, "Supplier tidak ditemukan.");
          }
          resolvedSupplierName = resolvedSupplierName ?? supplier.name;
        }

        const dbItems = await tx.item.findMany({
          where: { id: { in: itemIds } },
          select: { id: true, baseUnit: true, fulfillmentMode: true, isActive: true },
        });
        const itemMap = new Map<bigint, StockedItemMeta>(
          dbItems.map((i) => [
            i.id,
            {
              id: i.id,
              baseUnit: i.baseUnit as BaseUnit,
              fulfillmentMode: i.fulfillmentMode,
              isActive: i.isActive,
            },
          ]),
        );

        const dbConversions =
          convIds.length > 0
            ? await tx.itemUnitConversion.findMany({
                where: { id: { in: convIds } },
                select: { id: true, itemId: true, toBaseMultiplier: true, isActive: true },
              })
            : [];
        const conversionMap = new Map<bigint, UnitConversionMeta>(
          dbConversions.map((c) => [
            c.id,
            {
              id: c.id,
              itemId: c.itemId,
              toBaseMultiplier: c.toBaseMultiplier.toFixed(6),
              isActive: c.isActive,
            },
          ]),
        );

        const resolvedLines = buildPurchaseDraftLines(input.lines, itemMap, conversionMap);

        // FR-PUR-011: Duplicate invoice warning (warning, not unconditional rejection).
        const draftWarnings: PurchaseWarning[] = [];
        if (input.invoiceNo) {
          const existingInvoice = await tx.purchase.findFirst({
            where: {
              outletId: tenant.outletId,
              invoiceNo: input.invoiceNo,
              NOT: { status: "CANCELLED" },
            },
            select: { id: true },
          });
          if (existingInvoice) {
            draftWarnings.push({
              code: "DUPLICATE_INVOICE",
              message: `Nomor nota "${input.invoiceNo}" sudah pernah dicatat di outlet ini.`,
            });
          }
        }

        const createdHeader = await tx.purchase.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            supplierId,
            supplierName: resolvedSupplierName,
            invoiceNo: input.invoiceNo ?? null,
            receivedAt: new Date(input.receivedAt),
            status: "DRAFT",
          },
        });

        await tx.purchaseItem.createMany({
          data: resolvedLines.map((line) => ({
            organizationId: tenant.organizationId,
            purchaseId: createdHeader.id,
            itemId: line.itemId,
            unitConversionId: line.unitConversionId,
            conversionSnapshot: line.conversionSnapshot,
            qtyPurchased: line.qtyPurchased,
            baseQtyAdded: line.baseQtyAdded,
            totalCost: line.totalCost,
          })),
        });

        const purchase = await tx.purchase.findUniqueOrThrow({
          where: { id: createdHeader.id },
          include: {
            items: { orderBy: { id: "asc" } },
          },
        });

        return { created: purchase, warnings: draftWarnings };
      },
    );

    return {
      id: created.id.toString(),
      supplierId: created.supplierId ? created.supplierId.toString() : null,
      supplierName: created.supplierName,
      invoiceNo: created.invoiceNo,
      receivedAt: created.receivedAt.toISOString(),
      status: created.status,
      inventoryTransactionId: created.inventoryTransactionId
        ? created.inventoryTransactionId.toString()
        : null,
      items: created.items.map((item) =>
        redactCostFields(
          {
            id: item.id.toString(),
            itemId: item.itemId.toString(),
            unitConversionId: item.unitConversionId ? item.unitConversionId.toString() : null,
            conversionSnapshot: item.conversionSnapshot.toFixed(6),
            qtyPurchased: item.qtyPurchased.toFixed(6),
            baseQtyAdded: item.baseQtyAdded.toFixed(6),
            totalCost: item.totalCost.toFixed(6),
          },
          tenant.permissions,
          ["totalCost"],
        ),
      ),
      warnings,
    };
  }

  async postReceipt(
    tenant: TenantContext,
    purchaseId: bigint,
    idempotencyKey: string,
  ): Promise<PostPurchaseReceiptResult> {
    const purchase = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.purchase.findUnique({
        where: { id: purchaseId },
        include: { items: { orderBy: { id: "asc" } } },
      }),
    );

    if (!purchase || purchase.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Draft pembelian tidak ditemukan.");
    }

    if (purchase.status === "CANCELLED") {
      throw new DomainException(
        ERROR_CODES.TRANSACTION_IMMUTABLE,
        "Pembelian yang dibatalkan tidak dapat diposting.",
      );
    }

    const lines = purchase.items.map((line) => ({
      itemId: line.itemId,
      direction: "IN" as const,
      movementType: "PURCHASE_IN",
      qty: line.baseQtyAdded.toFixed(6),
      totalCost: line.totalCost.toFixed(6),
    }));

    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: "PURCHASE_RECEIPT",
      idempotencyKey,
      effectiveAt: purchase.receivedAt,
      lines,
      beforeCommitHook: async (tx, inventoryTransactionId) => {
        // Atomic state transition guard: prevents posting an already-POSTED purchase with a new idempotency key.
        const updated = await tx.purchase.updateMany({
          where: { id: purchaseId, status: "DRAFT" },
          data: { status: "POSTED", inventoryTransactionId },
        });
        if (updated.count !== 1) {
          throw new DomainException(
            ERROR_CODES.TRANSACTION_IMMUTABLE,
            "Pembelian ini sudah pernah diposting.",
          );
        }
      },
    });

    return {
      purchaseId: purchase.id.toString(),
      status: "POSTED",
      posting,
    };
  }

  async listPurchases(tenant: TenantContext): Promise<readonly PurchaseView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.purchase.findMany({
        where: { outletId: tenant.outletId },
        orderBy: { id: "desc" },
        include: { items: { orderBy: { id: "asc" } } },
      }),
    );

    return rows.map((row) => ({
      id: row.id.toString(),
      supplierId: row.supplierId ? row.supplierId.toString() : null,
      supplierName: row.supplierName,
      invoiceNo: row.invoiceNo,
      receivedAt: row.receivedAt.toISOString(),
      status: row.status,
      inventoryTransactionId: row.inventoryTransactionId
        ? row.inventoryTransactionId.toString()
        : null,
      items: row.items.map((item) =>
        redactCostFields(
          {
            id: item.id.toString(),
            itemId: item.itemId.toString(),
            unitConversionId: item.unitConversionId ? item.unitConversionId.toString() : null,
            conversionSnapshot: item.conversionSnapshot.toFixed(6),
            qtyPurchased: item.qtyPurchased.toFixed(6),
            baseQtyAdded: item.baseQtyAdded.toFixed(6),
            totalCost: item.totalCost.toFixed(6),
          },
          tenant.permissions,
          ["totalCost"],
        ),
      ),
      warnings: [],
    }));
  }
}
