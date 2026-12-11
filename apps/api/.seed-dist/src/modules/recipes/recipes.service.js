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
exports.RecipesService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const recipes_helpers_1 = require("./recipes.helpers");
function mapBomError(err) {
    if (err instanceof domain_1.BomGraphError) {
        const code = err.code === "CIRCULAR_RECIPE"
            ? contracts_1.ERROR_CODES.CIRCULAR_RECIPE
            : err.code === "RECIPE_DEPTH_EXCEEDED"
                ? contracts_1.ERROR_CODES.RECIPE_DEPTH_EXCEEDED
                : contracts_1.ERROR_CODES.RECIPE_NOT_FOUND;
        throw new domain_exception_1.DomainException(code, err.message, { ...err.details });
    }
    if (err instanceof domain_1.DomainCalculationError) {
        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, err.message, {
            domainCode: err.code,
        });
    }
    throw err;
}
function assertUniqueIngredients(ingredients) {
    const seen = new Set();
    for (const ing of ingredients) {
        if (seen.has(ing.componentItemId)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Komponen bahan tidak boleh duplikat dalam satu resep.");
        }
        seen.add(ing.componentItemId);
        try {
            (0, domain_1.computeGrossIngredientQty)(ing.netQty, ing.wastePct);
        }
        catch (err) {
            mapBomError(err);
        }
    }
}
let RecipesService = class RecipesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createDraft(tenant, input) {
        assertUniqueIngredients(input.ingredients);
        const outputItemId = BigInt(input.outputItemId);
        const componentIds = input.ingredients.map((i) => BigInt(i.componentItemId));
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const outputItem = await tx.item.findUnique({
                where: { id: outputItemId },
                select: { id: true, itemType: true, isActive: true },
            });
            if (!outputItem || !outputItem.isActive) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Output item resep tidak ditemukan atau nonaktif.");
            }
            if (outputItem.itemType === "RAW_MATERIAL") {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "RAW_MATERIAL tidak dapat memiliki resep output.");
            }
            const activeComponents = await tx.item.findMany({
                where: { id: { in: componentIds }, isActive: true },
                select: { id: true },
            });
            if (activeComponents.length !== componentIds.length) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua komponen bahan resep harus aktif dan valid.");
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
    async updateDraft(tenant, recipeId, input) {
        if (input.ingredients) {
            assertUniqueIngredients(input.ingredients);
        }
        const updated = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const existing = await tx.recipe.findUnique({ where: { id: recipeId } });
            if (!existing) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
            }
            if (existing.status !== "DRAFT") {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Komposisi resep yang sudah PUBLISHED bersifat immutable; buat versi draft baru (T23).");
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
    async publishRecipe(tenant, recipeId, input) {
        const effectiveFrom = new Date(input.effectiveFrom);
        const published = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            // 1. Serialize all recipe publications per organization (SDD §6 & T06).
            await tx.$queryRaw `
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
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
            }
            if (draft.status !== "DRAFT") {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Hanya resep berstatus DRAFT yang dapat dipublikasikan.");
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
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "effectiveFrom versi baru harus lebih besar dari versi aktif saat ini (no retroactive overlap).");
            }
            // 3. Load all currently active published recipes in the organization and overlay this candidate.
            const activeRecipes = await tx.recipe.findMany({
                where: { status: "PUBLISHED", effectiveTo: null },
                include: {
                    outputItem: { select: { fulfillmentMode: true } },
                    ingredients: true,
                },
            });
            const graph = new Map();
            for (const r of activeRecipes) {
                graph.set(r.outputItemId.toString(), {
                    recipeId: r.id.toString(),
                    outputItemId: r.outputItemId.toString(),
                    fulfillmentMode: r.outputItem.fulfillmentMode,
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
                fulfillmentMode: draft.outputItem.fulfillmentMode,
                yieldQty: draft.yieldQty.toFixed(6),
                ingredients: draft.ingredients.map((i) => ({
                    componentItemId: i.componentItemId.toString(),
                    netQty: i.netQty.toFixed(6),
                    wastePct: i.wastePct.toFixed(6),
                })),
            });
            // 4. Validate entire dependency graph from every root that might reach or start from this candidate (T06, T07).
            try {
                (0, domain_1.validateRecipeGraph)(candidateOutputId, graph);
                for (const rootId of graph.keys()) {
                    (0, domain_1.validateRecipeGraph)(rootId, graph);
                }
            }
            catch (err) {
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
    async resolveConsumptionAtEventTime(tenant, outputItemId, requiredQty, eventTime, options = {}) {
        const { itemModes, publishedRecords } = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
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
            const modes = new Map(items.map((i) => [i.id.toString(), i.fulfillmentMode]));
            const records = recipes.map((r) => ({
                recipeId: r.id.toString(),
                outputItemId: r.outputItemId.toString(),
                fulfillmentMode: r.outputItem.fulfillmentMode,
                yieldQty: r.yieldQty.toFixed(6),
                effectiveFrom: r.effectiveFrom,
                effectiveTo: r.effectiveTo,
                ingredients: r.ingredients.map((i) => ({
                    componentItemId: i.componentItemId.toString(),
                    netQty: i.netQty.toFixed(6),
                    wastePct: i.wastePct.toFixed(6),
                })),
            }));
            return { itemModes: modes, publishedRecords: records };
        });
        const effectiveGraph = (0, recipes_helpers_1.selectEffectiveRecipesAt)(publishedRecords, eventTime);
        try {
            return (0, domain_1.resolveBomConsumption)(outputItemId.toString(), requiredQty, itemModes, effectiveGraph, options);
        }
        catch (err) {
            mapBomError(err);
        }
    }
    async listRecipes(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.recipe.findMany({
            orderBy: [{ outputItemId: "asc" }, { version: "desc" }],
            include: { ingredients: { orderBy: { id: "asc" } } },
        }));
        return rows.map((r) => this.toView(r));
    }
    /**
     * Read-only current recipe cost & margin estimator (FR-COST-002..006, T08, T32, T36, T38).
     * Works on both DRAFT (recipe builder preview) and PUBLISHED recipes with ZERO inventory mutation.
     * Requires `cost.read` permission (defense-in-depth alongside controller `@RequirePermissions`).
     */
    async estimateRecipeCost(tenant, recipeId, asOf = new Date()) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.COST_READ)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin cost.read diperlukan untuk melihat estimasi HPP dan margin resep.");
        }
        const loaded = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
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
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Resep tidak ditemukan.");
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
        const itemMetaById = new Map(loaded.items.map((item) => [item.id.toString(), item]));
        const itemModes = new Map(loaded.items.map((item) => [
            item.id.toString(),
            item.fulfillmentMode,
        ]));
        const publishedRecords = loaded.publishedRecipes.map((r) => ({
            recipeId: r.id.toString(),
            outputItemId: r.outputItemId.toString(),
            fulfillmentMode: r.outputItem.fulfillmentMode,
            yieldQty: r.yieldQty.toFixed(6),
            effectiveFrom: r.effectiveFrom,
            effectiveTo: r.effectiveTo,
            ingredients: r.ingredients.map((i) => ({
                componentItemId: i.componentItemId.toString(),
                netQty: i.netQty.toFixed(6),
                wastePct: i.wastePct.toFixed(6),
            })),
        }));
        const effectiveGraph = (0, recipes_helpers_1.selectEffectiveRecipesAt)(publishedRecords, asOf);
        const targetOutputId = loaded.targetRecipe.outputItemId.toString();
        const targetYieldQty = loaded.targetRecipe.yieldQty.toFixed(6);
        // Overlay target recipe (allows costing DRAFT builder previews or historical versions read-only)
        effectiveGraph.set(targetOutputId, {
            recipeId: loaded.targetRecipe.id.toString(),
            outputItemId: targetOutputId,
            fulfillmentMode: loaded.targetRecipe.outputItem.fulfillmentMode,
            yieldQty: targetYieldQty,
            ingredients: loaded.targetRecipe.ingredients.map((i) => ({
                componentItemId: i.componentItemId.toString(),
                netQty: i.netQty.toFixed(6),
                wastePct: i.wastePct.toFixed(6),
            })),
        });
        let resolution;
        try {
            (0, domain_1.validateRecipeGraph)(targetOutputId, effectiveGraph);
            resolution = (0, domain_1.resolveBomConsumption)(targetOutputId, targetYieldQty, itemModes, effectiveGraph, { expandRootIfStocked: true });
        }
        catch (err) {
            mapBomError(err);
        }
        const stockRecords = loaded.outletStocks.map((s) => ({
            itemId: s.itemId.toString(),
            currentQty: s.currentQty.toFixed(6),
            avgUnitCost: s.avgUnitCost !== null ? s.avgUnitCost.toFixed(10) : null,
            lastKnownCost: s.lastKnownCost !== null ? s.lastKnownCost.toFixed(10) : null,
            hasPriorMovement: s.lastMovementId !== null,
        }));
        const refRecords = loaded.costRefs.map((ref) => ({
            id: ref.id.toString(),
            itemId: ref.itemId.toString(),
            unitCost: ref.unitCost.toFixed(10),
            effectiveAt: ref.effectiveAt,
        }));
        const costBasisByItemId = (0, recipes_helpers_1.buildComponentCostBasisMap)(stockRecords, refRecords);
        let estimate;
        try {
            estimate = (0, domain_1.calculateRecipeCurrentCost)({
                yieldQty: targetYieldQty,
                leaves: resolution.leaves,
                costBasisByItemId,
                sellingPrice: loaded.targetRecipe.outputItem.sellingPrice !== null
                    ? loaded.targetRecipe.outputItem.sellingPrice.toFixed(2)
                    : null,
            });
        }
        catch (err) {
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
    toView(recipe) {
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
};
exports.RecipesService = RecipesService;
exports.RecipesService = RecipesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], RecipesService);
//# sourceMappingURL=recipes.service.js.map