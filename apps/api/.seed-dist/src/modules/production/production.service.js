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
exports.ProductionService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const recipes_service_1 = require("../recipes/recipes.service");
const production_helpers_1 = require("./production.helpers");
let ProductionService = class ProductionService {
    prisma;
    inventoryDomain;
    recipesService;
    constructor(prisma, inventoryDomain, recipesService) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
        this.recipesService = recipesService;
    }
    async createDraft(tenant, input) {
        const recipeId = BigInt(input.recipeId);
        const producedAt = new Date(input.producedAt);
        // 1. Validate recipe & output item first under tenant context
        const recipe = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.recipe.findUnique({
            where: { id: recipeId },
            include: {
                outputItem: {
                    select: { id: true, itemType: true, fulfillmentMode: true, isActive: true },
                },
            },
        }));
        if (!recipe) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Resep produksi tidak ditemukan.");
        }
        if (recipe.status !== "PUBLISHED") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Hanya resep berstatus PUBLISHED yang dapat digunakan untuk batch produksi.");
        }
        if (!recipe.outputItem.isActive || recipe.outputItem.fulfillmentMode !== "STOCKED") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Output item produksi harus aktif dan bertipe STOCKED.");
        }
        // 2. Resolve default inputs from recipe BOM at `producedAt` when caller omits overrides
        let resolvedInputs;
        if (input.inputs && input.inputs.length > 0) {
            resolvedInputs = input.inputs.map((line) => ({
                itemId: BigInt(line.itemId),
                consumedQty: line.consumedQty,
            }));
        }
        else {
            const bom = await this.recipesService.resolveConsumptionAtEventTime(tenant, recipe.outputItemId, input.expectedYieldQty, producedAt, { expandRootIfStocked: true });
            resolvedInputs = bom.leaves.map((leaf) => ({
                itemId: BigInt(leaf.itemId),
                consumedQty: leaf.qty,
            }));
        }
        // Validate unique input items & STOCKED status
        const inputItemIds = Array.from(new Set(resolvedInputs.map((i) => i.itemId)));
        if (inputItemIds.length !== resolvedInputs.length) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Bahan input produksi tidak boleh duplikat dalam satu batch.");
        }
        if (inputItemIds.some((id) => id === recipe.outputItemId)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Output item tidak boleh menjadi input dari batch produksinya sendiri.");
        }
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const activeStockedInputs = await tx.item.findMany({
                where: {
                    id: { in: inputItemIds },
                    isActive: true,
                    fulfillmentMode: "STOCKED",
                },
                select: { id: true },
            });
            if (activeStockedInputs.length !== inputItemIds.length) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua bahan input produksi harus aktif dan bertipe STOCKED.");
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
    async postBatch(tenant, batchId, idempotencyKey, input) {
        const batch = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.productionBatch.findUnique({
            where: { id: batchId },
            include: { inputs: { orderBy: { id: "asc" } } },
        }));
        if (!batch || batch.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Batch produksi tidak ditemukan.");
        }
        const finalInputs = input.inputs && input.inputs.length > 0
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
            const validCount = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.item.count({
                where: {
                    id: { in: overrideIds },
                    isActive: true,
                    fulfillmentMode: "STOCKED",
                },
            }));
            if (validCount !== overrideIds.length) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua bahan input aktual produksi harus aktif dan bertipe STOCKED.");
            }
        }
        const postingLines = (0, production_helpers_1.buildProductionPostingLines)(finalInputs, batch.outputItemId, input.actualYieldQty);
        const expectedYieldStr = batch.expectedYieldQty.toFixed(6);
        const posting = await this.inventoryDomain.postMovements(tenant, {
            operation: "PRODUCTION_POST",
            idempotencyKey,
            effectiveAt: batch.producedAt,
            lines: postingLines,
            beforeCommitHook: async (tx, inventoryTransactionId, postedMovements) => {
                const summary = (0, production_helpers_1.summarizePostedProductionMovements)(postedMovements, expectedYieldStr, input.actualYieldQty);
                const targetStatus = summary.valuation.outcome === "FAILED_LOSS" ? "FAILED" : "POSTED";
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
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Batch produksi sudah diposting sebelumnya dan bersifat immutable.");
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
                }
                else {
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
        const summary = (0, production_helpers_1.summarizePostedProductionMovements)(posting.movements, expectedYieldStr, input.actualYieldQty);
        const refreshed = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.productionBatch.findUniqueOrThrow({
            where: { id: batchId },
            include: { inputs: { orderBy: { id: "asc" } } },
        }));
        const baseResult = {
            batch: this.toView(refreshed, tenant),
            outcome: summary.valuation.outcome,
            yieldVarianceQty: summary.valuation.yieldVarianceQty,
            outputUnitCost: summary.valuation.outputUnitCost,
            productionLoss: summary.valuation.productionLoss,
            posting,
        };
        return (0, permissions_1.redactCostFields)(baseResult, tenant.permissions, ["outputUnitCost", "productionLoss"]);
    }
    async listBatches(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.productionBatch.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ producedAt: "desc" }, { id: "desc" }],
            include: { inputs: { orderBy: { id: "asc" } } },
        }));
        return rows.map((row) => this.toView(row, tenant));
    }
    toView(batch, tenant) {
        const raw = {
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
            inputs: batch.inputs.map((inp) => (0, permissions_1.redactCostFields)({
                id: inp.id.toString(),
                itemId: inp.itemId.toString(),
                consumedQty: inp.consumedQty.toFixed(6),
                unitCostSnapshot: inp.unitCostSnapshot ? inp.unitCostSnapshot.toFixed(10) : null,
                totalCost: inp.totalCost ? inp.totalCost.toFixed(6) : null,
            }, tenant.permissions, ["unitCostSnapshot", "totalCost"])),
        };
        return (0, permissions_1.redactCostFields)(raw, tenant.permissions, ["totalCost"]);
    }
};
exports.ProductionService = ProductionService;
exports.ProductionService = ProductionService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService,
        recipes_service_1.RecipesService])
], ProductionService);
//# sourceMappingURL=production.service.js.map