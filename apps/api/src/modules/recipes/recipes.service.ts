import { Injectable } from "@nestjs/common";
import {
  ERROR_CODES,
  type CreateRecipeDraftRequest,
  type PublishRecipeRequest,
  type UpdateRecipeDraftRequest,
} from "@kalastock/contracts";
import {
  BomGraphError,
  calculateRecipeCurrentCost,
  computeGrossIngredientQty,
  DomainCalculationError,
  resolveBomConsumption,
  validateRecipeGraph,
  type BomFulfillmentMode,
  type BomRecipeNode,
  type BomResolutionResult,
  type RecipeCostCompleteness,
  type RecipeCostEstimate,
  type RecipeMarginMetrics,
  type ResolvedComponentCost,
} from "@kalastock/domain";
import { PERMISSIONS } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  buildComponentCostBasisMap,
  selectEffectiveRecipesAt,
  type ItemCostReferenceRecord,
  type OutletStockCostRecord,
  type PublishedRecipeIntervalRecord,
} from "./recipes.helpers";

export interface RecipeView {
  readonly id: string;
  readonly outputItemId: string;
  readonly version: number;
  readonly yieldQty: string;
  readonly status: string;
  readonly effectiveFrom: string | null;
  readonly effectiveTo: string | null;
  readonly ingredients: readonly {
    readonly id: string;
    readonly componentItemId: string;
    readonly netQty: string;
    readonly wastePct: string;
  }[];
}

export interface RecipeCostComponentView extends ResolvedComponentCost {
  readonly sku: string;
  readonly name: string;
  readonly baseUnit: string;
}

export interface RecipeCostEstimateView {
  readonly readOnly: true;
  readonly recipeId: string;
  readonly recipeVersion: number;
  readonly recipeStatus: string;
  readonly outputItemId: string;
  readonly outputItemSku: string;
  readonly outputItemName: string;
  readonly outputBaseUnit: string;
  readonly asOf: string;
  readonly yieldQty: string;
  readonly costCompleteness: RecipeCostCompleteness;
  readonly totalBatchCost: string | null;
  readonly unitCost: string | null;
  readonly unitCostDisplay: string | null;
  readonly margin: RecipeMarginMetrics;
  readonly components: readonly RecipeCostComponentView[];
  readonly missingItemIds: readonly string[];
}

function mapBomError(err: unknown): never {
  if (err instanceof BomGraphError) {
    const code =
      err.code === "CIRCULAR_RECIPE"
        ? ERROR_CODES.CIRCULAR_RECIPE
        : err.code === "RECIPE_DEPTH_EXCEEDED"
          ? ERROR_CODES.RECIPE_DEPTH_EXCEEDED
          : ERROR_CODES.RECIPE_NOT_FOUND;
    throw new DomainException(code, err.message, { ...err.details });
  }
  if (err instanceof DomainCalculationError) {
    throw new DomainException(ERROR_CODES.VALIDATION_ERROR, err.message, {
      domainCode: err.code,
    });
  }
  throw err;
}

function assertUniqueIngredients(
  ingredients: readonly { readonly componentItemId: string; readonly netQty: string; readonly wastePct: string }[],
): void {
  const seen = new Set<string>();
  for (const ing of ingredients) {
    if (seen.has(ing.componentItemId)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Komponen bahan tidak boleh duplikat dalam satu resep.",
      );
    }
    seen.add(ing.componentItemId);
    try {
      computeGrossIngredientQty(ing.netQty, ing.wastePct);
    } catch (err) {
      mapBomError(err);
    }
  }
}

@Injectable()
export class RecipesService {
  constructor(private readonly prisma: PrismaService) {}

  async createDraft(tenant: TenantContext, input: CreateRecipeDraftRequest): Promise<RecipeView> {
    assertUniqueIngredients(input.ingredients);
    const outputItemId = BigInt(input.outputItemId);
    const componentIds = input.ingredients.map((i) => BigInt(i.componentItemId));

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const outputItem = await tx.item.findUnique({
        where: { id: outputItemId },
        select: { id: true, itemType: true, isActive: true },
      });
      if (!outputItem || !outputItem.isActive) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Output item resep tidak ditemukan atau nonaktif.");
      }
      if (outputItem.itemType === "RAW_MATERIAL") {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "RAW_MATERIAL tidak dapat memiliki resep output.",
        );
      }

      const activeComponents = await tx.item.findMany({
        where: { id: { in: componentIds }, isActive: true },
        select: { id: true },
      });
      if (activeComponents.length !== componentIds.length) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Semua komponen bahan resep harus aktif dan valid.",
        );
      }

      const latest = await tx.recipe.findFirst({
        where: { outputItemId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const nextVersion = (latest?.version ?? 0) + 1;

      const header = await tx.recipe.create({
        data: {
          organizationId: tenant.organizationId,
          outputItemId,
          version: nextVersion,
          yieldQty: input.yieldQty,
          status: "DRAFT",
        },
      });

      await tx.recipeIngredient.createMany({
        data: input.ingredients.map((ing) => ({
          organizationId: tenant.organizationId,
          recipeId: header.id,
          componentItemId: BigInt(ing.componentItemId),
          netQty: ing.netQty,
          wastePct: ing.wastePct,
        })),
      });

      return tx.recipe.findUniqueOrThrow({
        where: { id: header.id },
        include: { ingredients: { orderBy: { id: "asc" } } },
      });
    });

    return this.toView(created);
  }

  async updateDraft(
    tenant: TenantContext,
    recipeId: bigint,
    input: UpdateRecipeDraftRequest,
  ): Promise<RecipeView> {
    if (input.ingredients) {
      assertUniqueIngredients(input.ingredients);
    }

    const updated = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const existing = await tx.recipe.findUnique({ where: { id: recipeId } });
      if (!existing) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
      }
      if (existing.status !== "DRAFT") {
        throw new DomainException(
          ERROR_CODES.TRANSACTION_IMMUTABLE,
          "Komposisi resep yang sudah PUBLISHED bersifat immutable; buat versi draft baru (T23).",
        );
      }

      if (input.yieldQty !== undefined) {
        await tx.recipe.update({
          where: { id: recipeId },
          data: { yieldQty: input.yieldQty },
        });
      }

      if (input.ingredients) {
        await tx.recipeIngredient.deleteMany({ where: { recipeId } });
        await tx.recipeIngredient.createMany({
          data: input.ingredients.map((ing) => ({
            organizationId: tenant.organizationId,
            recipeId,
            componentItemId: BigInt(ing.componentItemId),
            netQty: ing.netQty,
            wastePct: ing.wastePct,
          })),
        });
      }

      return tx.recipe.findUniqueOrThrow({
        where: { id: recipeId },
        include: { ingredients: { orderBy: { id: "asc" } } },
      });
    });

    return this.toView(updated);
  }

  /**
   * Publishes a recipe version under an organization-level row lock (SDD §6 & T06)
   * so concurrent circular publications cannot race past cycle/depth validation.
   */
  async publishRecipe(
    tenant: TenantContext,
    recipeId: bigint,
    input: PublishRecipeRequest,
  ): Promise<RecipeView> {
    const effectiveFrom = new Date(input.effectiveFrom);

    const published = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      // 1. Serialize all recipe publications per organization (SDD §6 & T06).
      await tx.$queryRaw`
        SELECT id FROM organizations WHERE id = ${tenant.organizationId} FOR UPDATE
      `;

      const draft = await tx.recipe.findUnique({
        where: { id: recipeId },
        include: {
          outputItem: { select: { fulfillmentMode: true } },
          ingredients: { orderBy: { id: "asc" } },
        },
      });
      if (!draft) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
      }
      if (draft.status !== "DRAFT") {
        throw new DomainException(
          ERROR_CODES.TRANSACTION_IMMUTABLE,
          "Hanya resep berstatus DRAFT yang dapat dipublikasikan.",
        );
      }

      // 2. Check non-overlapping / non-retroactive effective interval against current active version.
      const currentActive = await tx.recipe.findFirst({
        where: {
          outputItemId: draft.outputItemId,
          status: "PUBLISHED",
          effectiveTo: null,
        },
      });
      if (currentActive && currentActive.effectiveFrom && effectiveFrom <= currentActive.effectiveFrom) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "effectiveFrom versi baru harus lebih besar dari versi aktif saat ini (no retroactive overlap).",
        );
      }

      // 3. Load all currently active published recipes in the organization and overlay this candidate.
      const activeRecipes = await tx.recipe.findMany({
        where: { status: "PUBLISHED", effectiveTo: null },
        include: {
          outputItem: { select: { fulfillmentMode: true } },
          ingredients: true,
        },
      });

      const graph = new Map<string, BomRecipeNode>();
      for (const r of activeRecipes) {
        graph.set(r.outputItemId.toString(), {
          recipeId: r.id.toString(),
          outputItemId: r.outputItemId.toString(),
          fulfillmentMode: r.outputItem.fulfillmentMode as BomFulfillmentMode,
          yieldQty: r.yieldQty.toFixed(6),
          ingredients: r.ingredients.map((i) => ({
            componentItemId: i.componentItemId.toString(),
            netQty: i.netQty.toFixed(6),
            wastePct: i.wastePct.toFixed(6),
          })),
        });
      }

      const candidateOutputId = draft.outputItemId.toString();
      graph.set(candidateOutputId, {
        recipeId: draft.id.toString(),
        outputItemId: candidateOutputId,
        fulfillmentMode: draft.outputItem.fulfillmentMode as BomFulfillmentMode,
        yieldQty: draft.yieldQty.toFixed(6),
        ingredients: draft.ingredients.map((i) => ({
          componentItemId: i.componentItemId.toString(),
          netQty: i.netQty.toFixed(6),
          wastePct: i.wastePct.toFixed(6),
        })),
      });

      // 4. Validate entire dependency graph from every root that might reach or start from this candidate (T06, T07).
      try {
        validateRecipeGraph(candidateOutputId, graph);
        for (const rootId of graph.keys()) {
          validateRecipeGraph(rootId, graph);
        }
      } catch (err) {
        mapBomError(err);
      }

      // 5. Close previous active version's interval [oldFrom, effectiveFrom) and publish new version.
      if (currentActive) {
        await tx.recipe.update({
          where: { id: currentActive.id },
          data: { effectiveTo: effectiveFrom },
        });
      }

      return tx.recipe.update({
        where: { id: draft.id },
        data: {
          status: "PUBLISHED",
          effectiveFrom,
          effectiveTo: null,
          publishedBy: tenant.userId,
        },
        include: { ingredients: { orderBy: { id: "asc" } } },
      });
    });

    return this.toView(published);
  }

  /**
   * Resolves leaf STOCKED consumption at a specific `eventTime` (sold_at / produced_at) — T08 & T23.
   */
  async resolveConsumptionAtEventTime(
    tenant: TenantContext,
    outputItemId: bigint,
    requiredQty: string,
    eventTime: Date,
    options: { readonly expandRootIfStocked?: boolean } = {},
  ): Promise<BomResolutionResult> {
    const { itemModes, publishedRecords } = await withTenantContext(
      this.prisma,
      tenant.organizationId,
      async (tx) => {
        const items = await tx.item.findMany({
          select: { id: true, fulfillmentMode: true },
        });
        const recipes = await tx.recipe.findMany({
          where: { status: "PUBLISHED", effectiveFrom: { not: null } },
          include: {
            outputItem: { select: { fulfillmentMode: true } },
            ingredients: true,
          },
        });

        const modes = new Map<string, BomFulfillmentMode>(
          items.map((i) => [i.id.toString(), i.fulfillmentMode as BomFulfillmentMode]),
        );

        const records: PublishedRecipeIntervalRecord[] = recipes.map((r) => ({
          recipeId: r.id.toString(),
          outputItemId: r.outputItemId.toString(),
          fulfillmentMode: r.outputItem.fulfillmentMode as BomFulfillmentMode,
          yieldQty: r.yieldQty.toFixed(6),
          effectiveFrom: r.effectiveFrom!,
          effectiveTo: r.effectiveTo,
          ingredients: r.ingredients.map((i) => ({
            componentItemId: i.componentItemId.toString(),
            netQty: i.netQty.toFixed(6),
            wastePct: i.wastePct.toFixed(6),
          })),
        }));

        return { itemModes: modes, publishedRecords: records };
      },
    );

    const effectiveGraph = selectEffectiveRecipesAt(publishedRecords, eventTime);

    try {
      return resolveBomConsumption(
        outputItemId.toString(),
        requiredQty,
        itemModes,
        effectiveGraph,
        options,
      );
    } catch (err) {
      mapBomError(err);
    }
  }

  async listRecipes(tenant: TenantContext): Promise<readonly RecipeView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.recipe.findMany({
        orderBy: [{ outputItemId: "asc" }, { version: "desc" }],
        include: { ingredients: { orderBy: { id: "asc" } } },
      }),
    );
    return rows.map((r) => this.toView(r));
  }

  /**
   * Read-only current recipe cost & margin estimator (FR-COST-002..006, T08, T32, T36, T38).
   * Works on both DRAFT (recipe builder preview) and PUBLISHED recipes with ZERO inventory mutation.
   * Requires `cost.read` permission (defense-in-depth alongside controller `@RequirePermissions`).
   */
  async estimateRecipeCost(
    tenant: TenantContext,
    recipeId: bigint,
    asOf: Date = new Date(),
  ): Promise<RecipeCostEstimateView> {
    if (!tenant.permissions.has(PERMISSIONS.COST_READ)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin cost.read diperlukan untuk melihat estimasi HPP dan margin resep.",
      );
    }

    const loaded = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const targetRecipe = await tx.recipe.findUnique({
        where: { id: recipeId },
        include: {
          outputItem: {
            select: {
              id: true,
              sku: true,
              name: true,
              baseUnit: true,
              fulfillmentMode: true,
              sellingPrice: true,
            },
          },
          ingredients: { orderBy: { id: "asc" } },
        },
      });
      if (!targetRecipe) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
      }

      const [items, publishedRecipes, outletStocks, costRefs] = await Promise.all([
        tx.item.findMany({
          select: {
            id: true,
            sku: true,
            name: true,
            baseUnit: true,
            fulfillmentMode: true,
          },
        }),
        tx.recipe.findMany({
          where: { status: "PUBLISHED", effectiveFrom: { not: null } },
          include: {
            outputItem: { select: { fulfillmentMode: true } },
            ingredients: true,
          },
        }),
        tx.outletItemStock.findMany({
          where: { outletId: tenant.outletId },
          select: {
            itemId: true,
            currentQty: true,
            avgUnitCost: true,
            lastKnownCost: true,
            lastMovementId: true,
          },
        }),
        tx.itemCostReference.findMany({
          where: { outletId: tenant.outletId },
          select: {
            id: true,
            itemId: true,
            unitCost: true,
            effectiveAt: true,
          },
        }),
      ]);

      return { targetRecipe, items, publishedRecipes, outletStocks, costRefs };
    });

    const itemMetaById = new Map(
      loaded.items.map((item) => [item.id.toString(), item]),
    );
    const itemModes = new Map<string, BomFulfillmentMode>(
      loaded.items.map((item) => [
        item.id.toString(),
        item.fulfillmentMode as BomFulfillmentMode,
      ]),
    );

    const publishedRecords: PublishedRecipeIntervalRecord[] = loaded.publishedRecipes.map((r) => ({
      recipeId: r.id.toString(),
      outputItemId: r.outputItemId.toString(),
      fulfillmentMode: r.outputItem.fulfillmentMode as BomFulfillmentMode,
      yieldQty: r.yieldQty.toFixed(6),
      effectiveFrom: r.effectiveFrom!,
      effectiveTo: r.effectiveTo,
      ingredients: r.ingredients.map((i) => ({
        componentItemId: i.componentItemId.toString(),
        netQty: i.netQty.toFixed(6),
        wastePct: i.wastePct.toFixed(6),
      })),
    }));

    const effectiveGraph = selectEffectiveRecipesAt(publishedRecords, asOf);
    const targetOutputId = loaded.targetRecipe.outputItemId.toString();
    const targetYieldQty = loaded.targetRecipe.yieldQty.toFixed(6);

    // Overlay target recipe (allows costing DRAFT builder previews or historical versions read-only)
    effectiveGraph.set(targetOutputId, {
      recipeId: loaded.targetRecipe.id.toString(),
      outputItemId: targetOutputId,
      fulfillmentMode: loaded.targetRecipe.outputItem.fulfillmentMode as BomFulfillmentMode,
      yieldQty: targetYieldQty,
      ingredients: loaded.targetRecipe.ingredients.map((i) => ({
        componentItemId: i.componentItemId.toString(),
        netQty: i.netQty.toFixed(6),
        wastePct: i.wastePct.toFixed(6),
      })),
    });

    let resolution: BomResolutionResult;
    try {
      validateRecipeGraph(targetOutputId, effectiveGraph);
      resolution = resolveBomConsumption(
        targetOutputId,
        targetYieldQty,
        itemModes,
        effectiveGraph,
        { expandRootIfStocked: true },
      );
    } catch (err) {
      mapBomError(err);
    }

    const stockRecords: OutletStockCostRecord[] = loaded.outletStocks.map((s) => ({
      itemId: s.itemId.toString(),
      currentQty: s.currentQty.toFixed(6),
      avgUnitCost: s.avgUnitCost !== null ? s.avgUnitCost.toFixed(10) : null,
      lastKnownCost: s.lastKnownCost !== null ? s.lastKnownCost.toFixed(10) : null,
      hasPriorMovement: s.lastMovementId !== null,
    }));

    const refRecords: ItemCostReferenceRecord[] = loaded.costRefs.map((ref) => ({
      id: ref.id.toString(),
      itemId: ref.itemId.toString(),
      unitCost: ref.unitCost.toFixed(10),
      effectiveAt: ref.effectiveAt,
    }));

    const costBasisByItemId = buildComponentCostBasisMap(stockRecords, refRecords);

    let estimate: RecipeCostEstimate;
    try {
      estimate = calculateRecipeCurrentCost({
        yieldQty: targetYieldQty,
        leaves: resolution.leaves,
        costBasisByItemId,
        sellingPrice:
          loaded.targetRecipe.outputItem.sellingPrice !== null
            ? loaded.targetRecipe.outputItem.sellingPrice.toFixed(2)
            : null,
      });
    } catch (err) {
      mapBomError(err);
    }

    return {
      readOnly: true,
      recipeId: loaded.targetRecipe.id.toString(),
      recipeVersion: loaded.targetRecipe.version,
      recipeStatus: loaded.targetRecipe.status,
      outputItemId: targetOutputId,
      outputItemSku: loaded.targetRecipe.outputItem.sku,
      outputItemName: loaded.targetRecipe.outputItem.name,
      outputBaseUnit: loaded.targetRecipe.outputItem.baseUnit,
      asOf: asOf.toISOString(),
      yieldQty: estimate.yieldQty,
      costCompleteness: estimate.costCompleteness,
      totalBatchCost: estimate.totalBatchCost,
      unitCost: estimate.unitCost,
      unitCostDisplay: estimate.unitCostDisplay,
      margin: estimate.margin,
      components: estimate.components.map((comp) => {
        const meta = itemMetaById.get(comp.itemId);
        return {
          ...comp,
          sku: meta?.sku ?? "",
          name: meta?.name ?? "",
          baseUnit: meta?.baseUnit ?? "",
        };
      }),
      missingItemIds: estimate.missingItemIds,
    };
  }

  private toView(recipe: {
    id: bigint;
    outputItemId: bigint;
    version: number;
    yieldQty: { toFixed(dp: number): string };
    status: string;
    effectiveFrom: Date | null;
    effectiveTo: Date | null;
    ingredients: {
      id: bigint;
      componentItemId: bigint;
      netQty: { toFixed(dp: number): string };
      wastePct: { toFixed(dp: number): string };
    }[];
  }): RecipeView {
    return {
      id: recipe.id.toString(),
      outputItemId: recipe.outputItemId.toString(),
      version: recipe.version,
      yieldQty: recipe.yieldQty.toFixed(6),
      status: recipe.status,
      effectiveFrom: recipe.effectiveFrom ? recipe.effectiveFrom.toISOString() : null,
      effectiveTo: recipe.effectiveTo ? recipe.effectiveTo.toISOString() : null,
      ingredients: recipe.ingredients.map((ing) => ({
        id: ing.id.toString(),
        componentItemId: ing.componentItemId.toString(),
        netQty: ing.netQty.toFixed(6),
        wastePct: ing.wastePct.toFixed(6),
      })),
    };
  }
}
