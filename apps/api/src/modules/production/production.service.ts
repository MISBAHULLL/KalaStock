import { Injectable } from "@nestjs/common";
import {
  ERROR_CODES,
  type CreateProductionBatchRequest,
  type PostProductionBatchRequest,
} from "@kalastock/contracts";
import type { ProductionOutcome } from "@kalastock/domain";
import { redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
import {
  buildProductionPostingLines,
  summarizePostedProductionMovements,
  type ProductionInputToPost,
} from "./production.helpers";

export interface ProductionBatchInputView {
  readonly id: string;
  readonly itemId: string;
  readonly consumedQty: string;
  readonly unitCostSnapshot?: string | null;
  readonly totalCost?: string | null;
}

export interface ProductionBatchView {
  readonly id: string;
  readonly recipeId: string;
  readonly outputItemId: string;
  readonly expectedYieldQty: string;
  readonly actualYieldQty: string | null;
  readonly totalCost?: string | null;
  readonly status: string;
  readonly producedAt: string;
  readonly inventoryTransactionId: string | null;
  readonly inputs: readonly ProductionBatchInputView[];
}

export interface PostProductionBatchResult {
  readonly batch: ProductionBatchView;
  readonly outcome: ProductionOutcome;
  readonly yieldVarianceQty: string;
  readonly outputUnitCost?: string | null;
  readonly productionLoss?: string;
  readonly posting: PostInventoryResult;
}

@Injectable()
export class ProductionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
    private readonly recipesService: RecipesService,
  ) {}

  async createDraft(
    tenant: TenantContext,
    input: CreateProductionBatchRequest,
  ): Promise<ProductionBatchView> {
    const recipeId = BigInt(input.recipeId);
    const producedAt = new Date(input.producedAt);

    // 1. Validate recipe & output item first under tenant context
    const recipe = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.recipe.findUnique({
        where: { id: recipeId },
        include: {
          outputItem: {
            select: { id: true, itemType: true, fulfillmentMode: true, isActive: true },
          },
        },
      }),
    );

    if (!recipe) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Resep produksi tidak ditemukan.");
    }
    if (recipe.status !== "PUBLISHED") {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Hanya resep berstatus PUBLISHED yang dapat digunakan untuk batch produksi.",
      );
    }
    if (!recipe.outputItem.isActive || recipe.outputItem.fulfillmentMode !== "STOCKED") {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Output item produksi harus aktif dan bertipe STOCKED.",
      );
    }

    // 2. Resolve default inputs from recipe BOM at `producedAt` when caller omits overrides
    let resolvedInputs: ProductionInputToPost[];
    if (input.inputs && input.inputs.length > 0) {
      resolvedInputs = input.inputs.map((line) => ({
        itemId: BigInt(line.itemId),
        consumedQty: line.consumedQty,
      }));
    } else {
      const bom = await this.recipesService.resolveConsumptionAtEventTime(
        tenant,
        recipe.outputItemId,
        input.expectedYieldQty,
        producedAt,
        { expandRootIfStocked: true },
      );
      resolvedInputs = bom.leaves.map((leaf) => ({
        itemId: BigInt(leaf.itemId),
        consumedQty: leaf.qty,
      }));
    }

    // Validate unique input items & STOCKED status
    const inputItemIds = Array.from(new Set(resolvedInputs.map((i) => i.itemId)));
    if (inputItemIds.length !== resolvedInputs.length) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Bahan input produksi tidak boleh duplikat dalam satu batch.",
      );
    }
    if (inputItemIds.some((id) => id === recipe.outputItemId)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Output item tidak boleh menjadi input dari batch produksinya sendiri.",
      );
    }

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const activeStockedInputs = await tx.item.findMany({
        where: {
          id: { in: inputItemIds },
          isActive: true,
          fulfillmentMode: "STOCKED",
        },
        select: { id: true },
      });
      if (activeStockedInputs.length !== inputItemIds.length) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Semua bahan input produksi harus aktif dan bertipe STOCKED.",
        );
      }

      const header = await tx.productionBatch.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          recipeId: recipe.id,
          outputItemId: recipe.outputItemId,
          expectedYieldQty: input.expectedYieldQty,
          status: "DRAFT",
          producedAt,
        },
      });

      await tx.productionBatchInput.createMany({
        data: resolvedInputs.map((line) => ({
          organizationId: tenant.organizationId,
          productionBatchId: header.id,
          itemId: line.itemId,
          consumedQty: line.consumedQty,
        })),
      });

      return tx.productionBatch.findUniqueOrThrow({
        where: { id: header.id },
        include: { inputs: { orderBy: { id: "asc" } } },
      });
    });

    return this.toView(created, tenant);
  }

  /**
   * Atomically posts a production batch through InventoryDomainService (T09, T10, T21, T22):
   * - Acquires deterministic row locks across all input items + output item
   * - Validates locked input balances (T22: rejects 422 INSUFFICIENT_STOCK and rolls back atomically)
   * - Posts PRODUCTION_OUT for every input and (if actualYieldQty > 0) PRODUCTION_IN with exact input cost total (T09)
   * - When actualYieldQty = 0 (T10 failed batch), consumes inputs as loss and creates NO PRODUCTION_IN
   */
  async postBatch(
    tenant: TenantContext,
    batchId: bigint,
    idempotencyKey: string,
    input: PostProductionBatchRequest,
  ): Promise<PostProductionBatchResult> {
    const batch = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.productionBatch.findUnique({
        where: { id: batchId },
        include: { inputs: { orderBy: { id: "asc" } } },
      }),
    );

    if (!batch || batch.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Batch produksi tidak ditemukan.");
    }

    const finalInputs: ProductionInputToPost[] =
      input.inputs && input.inputs.length > 0
        ? input.inputs.map((line) => ({
            itemId: BigInt(line.itemId),
            consumedQty: line.consumedQty,
          }))
        : batch.inputs.map((line) => ({
            itemId: line.itemId,
            consumedQty: line.consumedQty.toFixed(6),
          }));

    // Validate override input items belong to org and are active STOCKED
    if (input.inputs && input.inputs.length > 0) {
      const overrideIds = Array.from(new Set(finalInputs.map((i) => i.itemId)));
      const validCount = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
        tx.item.count({
          where: {
            id: { in: overrideIds },
            isActive: true,
            fulfillmentMode: "STOCKED",
          },
        }),
      );
      if (validCount !== overrideIds.length) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Semua bahan input aktual produksi harus aktif dan bertipe STOCKED.",
        );
      }
    }

    const postingLines = buildProductionPostingLines(
      finalInputs,
      batch.outputItemId,
      input.actualYieldQty,
    );

    const expectedYieldStr = batch.expectedYieldQty.toFixed(6);

    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: "PRODUCTION_POST",
      idempotencyKey,
      effectiveAt: batch.producedAt,
      lines: postingLines,
      beforeCommitHook: async (tx, inventoryTransactionId, postedMovements) => {
        const summary = summarizePostedProductionMovements(
          postedMovements,
          expectedYieldStr,
          input.actualYieldQty,
        );
        const targetStatus =
          summary.valuation.outcome === "FAILED_LOSS" ? "FAILED" : "POSTED";

        // Atomic transition guard: prevents double-posting a finalized batch with a different key.
        const updated = await tx.productionBatch.updateMany({
          where: { id: batchId, status: "DRAFT" },
          data: {
            status: targetStatus,
            actualYieldQty: summary.valuation.actualYieldQty,
            totalCost: summary.valuation.totalInputCost,
            inventoryTransactionId,
          },
        });
        if (updated.count !== 1) {
          throw new DomainException(
            ERROR_CODES.TRANSACTION_IMMUTABLE,
            "Batch produksi sudah diposting sebelumnya dan bersifat immutable.",
          );
        }

        if (input.inputs && input.inputs.length > 0) {
          await tx.productionBatchInput.deleteMany({ where: { productionBatchId: batchId } });
          await tx.productionBatchInput.createMany({
            data: finalInputs.map((line) => {
              const snap = summary.inputCostByItemId.get(line.itemId.toString());
              return {
                organizationId: tenant.organizationId,
                productionBatchId: batchId,
                itemId: line.itemId,
                consumedQty: line.consumedQty,
                unitCostSnapshot: snap?.unitCostSnapshot ?? null,
                totalCost: snap?.totalCost ?? null,
              };
            }),
          });
        } else {
          for (const existingInput of batch.inputs) {
            const snap = summary.inputCostByItemId.get(existingInput.itemId.toString());
            await tx.productionBatchInput.update({
              where: { id: existingInput.id },
              data: {
                unitCostSnapshot: snap?.unitCostSnapshot ?? null,
                totalCost: snap?.totalCost ?? null,
              },
            });
          }
        }
      },
    });

    const summary = summarizePostedProductionMovements(
      posting.movements,
      expectedYieldStr,
      input.actualYieldQty,
    );

    const refreshed = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.productionBatch.findUniqueOrThrow({
        where: { id: batchId },
        include: { inputs: { orderBy: { id: "asc" } } },
      }),
    );

    const baseResult: PostProductionBatchResult = {
      batch: this.toView(refreshed, tenant),
      outcome: summary.valuation.outcome,
      yieldVarianceQty: summary.valuation.yieldVarianceQty,
      outputUnitCost: summary.valuation.outputUnitCost,
      productionLoss: summary.valuation.productionLoss,
      posting,
    };

    return redactCostFields(
      baseResult as unknown as Record<string, unknown>,
      tenant.permissions,
      ["outputUnitCost", "productionLoss"],
    ) as unknown as PostProductionBatchResult;
  }

  async listBatches(tenant: TenantContext): Promise<readonly ProductionBatchView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.productionBatch.findMany({
        where: { outletId: tenant.outletId },
        orderBy: [{ producedAt: "desc" }, { id: "desc" }],
        include: { inputs: { orderBy: { id: "asc" } } },
      }),
    );
    return rows.map((row) => this.toView(row, tenant));
  }

  private toView(
    batch: {
      id: bigint;
      recipeId: bigint;
      outputItemId: bigint;
      expectedYieldQty: { toFixed(dp: number): string };
      actualYieldQty: { toFixed(dp: number): string } | null;
      totalCost: { toFixed(dp: number): string } | null;
      status: string;
      producedAt: Date;
      inventoryTransactionId: bigint | null;
      inputs: {
        id: bigint;
        itemId: bigint;
        consumedQty: { toFixed(dp: number): string };
        unitCostSnapshot: { toFixed(dp: number): string } | null;
        totalCost: { toFixed(dp: number): string } | null;
      }[];
    },
    tenant: TenantContext,
  ): ProductionBatchView {
    const raw: ProductionBatchView = {
      id: batch.id.toString(),
      recipeId: batch.recipeId.toString(),
      outputItemId: batch.outputItemId.toString(),
      expectedYieldQty: batch.expectedYieldQty.toFixed(6),
      actualYieldQty: batch.actualYieldQty ? batch.actualYieldQty.toFixed(6) : null,
      totalCost: batch.totalCost ? batch.totalCost.toFixed(6) : null,
      status: batch.status,
      producedAt: batch.producedAt.toISOString(),
      inventoryTransactionId: batch.inventoryTransactionId
        ? batch.inventoryTransactionId.toString()
        : null,
      inputs: batch.inputs.map((inp) =>
        redactCostFields(
          {
            id: inp.id.toString(),
            itemId: inp.itemId.toString(),
            consumedQty: inp.consumedQty.toFixed(6),
            unitCostSnapshot: inp.unitCostSnapshot ? inp.unitCostSnapshot.toFixed(10) : null,
            totalCost: inp.totalCost ? inp.totalCost.toFixed(6) : null,
          },
          tenant.permissions,
          ["unitCostSnapshot", "totalCost"],
        ) as unknown as ProductionBatchInputView,
      ),
    };

    return redactCostFields(
      raw as unknown as Record<string, unknown>,
      tenant.permissions,
      ["totalCost"],
    ) as unknown as ProductionBatchView;
  }
}
