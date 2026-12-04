import { Injectable } from "@nestjs/common";
import {
  ERROR_CODES,
  type CreateCostReferenceRequest,
  type CreateItemRequest,
  type CreateUnitConversionRequest,
  type UpdateItemRequest,
} from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";

export interface CatalogItemView {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly itemType: string;
  readonly fulfillmentMode: string;
  readonly baseUnit: string;
  readonly isActive: boolean;
  readonly sellingPrice: string | null;
}

export interface UnitConversionView {
  readonly id: string;
  readonly itemId: string;
  readonly unitName: string;
  readonly toBaseMultiplier: string;
  readonly isActive: boolean;
}

export interface CostReferenceView {
  readonly id: string;
  readonly itemId: string;
  readonly unitCost: string;
  readonly reason: string;
  readonly effectiveAt: string;
}

function isPrismaUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async createItem(tenant: TenantContext, input: CreateItemRequest): Promise<CatalogItemView> {
    try {
      const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
        const item = await tx.item.create({
          data: {
            organizationId: tenant.organizationId,
            categoryId: input.categoryId ? BigInt(input.categoryId) : null,
            sku: input.sku,
            name: input.name,
            itemType: input.itemType,
            fulfillmentMode: input.fulfillmentMode,
            baseUnit: input.baseUnit,
            isActive: true,
            sellingPrice: input.sellingPrice ?? null,
          },
        });

        // Precreate zero-balance row for STOCKED items on the active outlet (SDD §6).
        if (input.fulfillmentMode === "STOCKED") {
          await tx.outletItemStock.create({
            data: {
              organizationId: tenant.organizationId,
              outletId: tenant.outletId,
              itemId: item.id,
              currentQty: "0.000000",
              signedBookValue: "0.000000",
              version: 0n,
              reorderPointQty: "0.000000",
            },
          });
        }

        return item;
      });

      return {
        id: created.id.toString(),
        sku: created.sku,
        name: created.name,
        itemType: created.itemType,
        fulfillmentMode: created.fulfillmentMode,
        baseUnit: created.baseUnit,
        isActive: created.isActive,
        sellingPrice: created.sellingPrice ? created.sellingPrice.toFixed(2) : null,
      };
    } catch (err) {
      if (isPrismaUniqueViolation(err)) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "SKU sudah digunakan di organisasi ini.",
          { field: "sku" },
          409,
        );
      }
      throw err;
    }
  }

  async listItems(
    tenant: TenantContext,
    filters: { readonly search?: string; readonly isActive?: boolean } = {},
  ): Promise<readonly CatalogItemView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.item.findMany({
        where: {
          ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
          ...(filters.search
            ? {
                OR: [
                  { name: { contains: filters.search, mode: "insensitive" } },
                  { sku: { contains: filters.search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        orderBy: { id: "asc" },
      }),
    );

    return rows.map((row) => ({
      id: row.id.toString(),
      sku: row.sku,
      name: row.name,
      itemType: row.itemType,
      fulfillmentMode: row.fulfillmentMode,
      baseUnit: row.baseUnit,
      isActive: row.isActive,
      sellingPrice: row.sellingPrice ? row.sellingPrice.toFixed(2) : null,
    }));
  }

  async updateItem(
    tenant: TenantContext,
    itemId: bigint,
    input: UpdateItemRequest,
  ): Promise<CatalogItemView> {
    const updated = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const existing = await tx.item.findUnique({ where: { id: itemId } });
      if (!existing) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Item tidak ditemukan.");
      }

      // FR-ITEM-010 / BR-ITEM / AC-025 / T33: Block deactivation if used in active recipe or non-zero balance/deficit.
      if (input.isActive === false && existing.isActive) {
        const activeRecipeRef = await tx.recipeIngredient.findFirst({
          where: {
            componentItemId: itemId,
            recipe: { status: "PUBLISHED" },
          },
          select: { id: true },
        });
        if (activeRecipeRef) {
          throw new DomainException(
            ERROR_CODES.VALIDATION_ERROR,
            "Item tidak dapat dinonaktifkan karena masih dipakai di resep aktif.",
            { itemId: itemId.toString() },
            409,
          );
        }

        const nonZeroStock = await tx.outletItemStock.findFirst({
          where: {
            itemId,
            NOT: { currentQty: "0" },
          },
          select: { id: true },
        });
        if (nonZeroStock) {
          throw new DomainException(
            ERROR_CODES.VALIDATION_ERROR,
            "Item tidak dapat dinonaktifkan karena masih memiliki saldo stok.",
            { itemId: itemId.toString() },
            409,
          );
        }

        const openDeficit = await tx.negativeStockDeficit.findFirst({
          where: { itemId, remainingQty: { gt: "0" } },
          select: { id: true },
        });
        if (openDeficit) {
          throw new DomainException(
            ERROR_CODES.VALIDATION_ERROR,
            "Item tidak dapat dinonaktifkan karena masih memiliki defisit terbuka.",
            { itemId: itemId.toString() },
            409,
          );
        }
      }

      return tx.item.update({
        where: { id: itemId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.categoryId !== undefined
            ? { categoryId: input.categoryId ? BigInt(input.categoryId) : null }
            : {}),
          ...(input.sellingPrice !== undefined ? { sellingPrice: input.sellingPrice } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    });

    return {
      id: updated.id.toString(),
      sku: updated.sku,
      name: updated.name,
      itemType: updated.itemType,
      fulfillmentMode: updated.fulfillmentMode,
      baseUnit: updated.baseUnit,
      isActive: updated.isActive,
      sellingPrice: updated.sellingPrice ? updated.sellingPrice.toFixed(2) : null,
    };
  }

  async createUnitConversion(
    tenant: TenantContext,
    itemId: bigint,
    input: CreateUnitConversionRequest,
  ): Promise<UnitConversionView> {
    try {
      const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
        const item = await tx.item.findUnique({ where: { id: itemId }, select: { id: true } });
        if (!item) {
          throw new DomainException(ERROR_CODES.NOT_FOUND, "Item tidak ditemukan.");
        }

        return tx.itemUnitConversion.create({
          data: {
            organizationId: tenant.organizationId,
            itemId,
            unitName: input.unitName,
            toBaseMultiplier: input.toBaseMultiplier,
            isActive: true,
          },
        });
      });

      return {
        id: created.id.toString(),
        itemId: created.itemId.toString(),
        unitName: created.unitName,
        toBaseMultiplier: created.toBaseMultiplier.toFixed(6),
        isActive: created.isActive,
      };
    } catch (err) {
      if (isPrismaUniqueViolation(err)) {
        throw new DomainException(
          ERROR_CODES.INVALID_UNIT_CONVERSION,
          "Nama satuan sudah terdaftar untuk item ini.",
          { unitName: input.unitName },
          409,
        );
      }
      throw err;
    }
  }

  async setCostReference(
  tenant: TenantContext,
  itemId: bigint,
  input: CreateCostReferenceRequest,
): Promise<CostReferenceView> {
  const ref = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
    const item = await tx.item.findUnique({
      where: { id: itemId },
      select: { id: true, fulfillmentMode: true },
    });

    if (!item) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Item tidak ditemukan.");
    }

    if (item.fulfillmentMode !== "STOCKED") {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Referensi biaya hanya berlaku untuk item bertipe STOCKED.",
      );
    }

    const createdRef = await tx.itemCostReference.create({
      data: {
        organizationId: tenant.organizationId,
        outletId: tenant.outletId,
        itemId,
        unitCost: input.unitCost,
        reason: input.reason,
        actorId: tenant.userId,
        effectiveAt: new Date(input.effectiveAt),
      },
    });

    await tx.outletItemStock.upsert({
      where: {
        outletId_itemId: {
          outletId: tenant.outletId,
          itemId,
        },
      },
      update: {
        lastKnownCost: input.unitCost,
      },
      create: {
        organizationId: tenant.organizationId,
        outletId: tenant.outletId,
        itemId,
        currentQty: "0.000000",
        signedBookValue: "0.000000",
        lastKnownCost: input.unitCost,
        version: 0n,
        reorderPointQty: "0.000000",
      },
    });

    return createdRef;
  });

  return {
    id: ref.id.toString(),
    itemId: ref.itemId.toString(),
    unitCost: ref.unitCost.toFixed(10),
    reason: ref.reason,
    effectiveAt: ref.effectiveAt.toISOString(),
  };
}
}
