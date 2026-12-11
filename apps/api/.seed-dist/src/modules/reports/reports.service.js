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
exports.ReportsService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const recipes_helpers_1 = require("../recipes/recipes.helpers");
const reports_helpers_1 = require("./reports.helpers");
function mapDomainError(err) {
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
let ReportsService = class ReportsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    assertCostRead(tenant) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.COST_READ)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin cost.read diperlukan untuk mengakses laporan profitabilitas dan simulator HPP.");
        }
    }
    /**
     * Read-only Profitability Report (FR-REPORT-002..015, T24, T32, T36).
     * Never modifies posted orders or cost snapshots; attributes cost_adjustments strictly by cutoffAt.
     */
    async getProfitabilityReport(tenant, query) {
        this.assertCostRead(tenant);
        const fromDate = query.from ? new Date(query.from) : undefined;
        const toDate = query.to ? new Date(query.to) : undefined;
        const cutoffDate = query.cutoffAt ? new Date(query.cutoffAt) : undefined;
        const loaded = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const orders = await tx.salesOrder.findMany({
                where: {
                    outletId: tenant.outletId,
                    status: "POSTED",
                    ...(fromDate || toDate
                        ? {
                            soldAt: {
                                ...(fromDate ? { gte: fromDate } : {}),
                                ...(toDate ? { lte: toDate } : {}),
                            },
                        }
                        : {}),
                },
                orderBy: [{ soldAt: "asc" }, { id: "asc" }],
                include: {
                    items: {
                        select: {
                            consumptions: { select: { id: true } },
                        },
                    },
                },
            });
            const orderIds = orders.map((o) => o.id);
            const consumptionIds = orders.flatMap((o) => o.items.flatMap((it) => it.consumptions.map((c) => c.id)));
            const [refunds, adjustments] = await Promise.all([
                orderIds.length > 0
                    ? tx.salesRefund.findMany({
                        where: { salesOrderId: { in: orderIds } },
                        orderBy: { id: "asc" },
                    })
                    : Promise.resolve([]),
                consumptionIds.length > 0
                    ? tx.costAdjustment.findMany({
                        where: {
                            outletId: tenant.outletId,
                            salesItemConsumptionId: { in: consumptionIds },
                            ...(cutoffDate ? { postedAt: { lte: cutoffDate } } : {}),
                        },
                        orderBy: [{ postedAt: "asc" }, { id: "asc" }],
                    })
                    : Promise.resolve([]),
            ]);
            return { orders, refunds, adjustments };
        });
        const summary = (0, domain_1.computeProfitabilityReport)({
            orders: loaded.orders.map((o) => ({
                id: o.id.toString(),
                netRevenue: o.netRevenue.toFixed(2),
                originalCogs: o.originalCogs !== null ? o.originalCogs.toFixed(6) : null,
                knownCogs: o.knownCogs.toFixed(6),
                costingStatus: o.costingStatus,
            })),
            refunds: loaded.refunds.map((r) => ({
                salesOrderId: r.salesOrderId.toString(),
                amount: r.amount.toFixed(2),
            })),
            costAdjustments: loaded.adjustments.map((a) => ({
                id: a.id.toString(),
                amount: a.amount.toFixed(6),
                postedAt: a.postedAt,
            })),
            mode: query.mode,
            ...(cutoffDate ? { cutoffAt: cutoffDate } : {}),
        });
        return {
            readOnly: true,
            outletId: tenant.outletId.toString(),
            period: {
                from: fromDate ? fromDate.toISOString() : null,
                to: toDate ? toDate.toISOString() : null,
            },
            summary,
            orders: loaded.orders.map((o) => ({
                id: o.id.toString(),
                externalReceiptNo: o.externalReceiptNo,
                sourceSystem: o.sourceSystem,
                soldAt: o.soldAt.toISOString(),
                netRevenue: o.netRevenue.toFixed(2),
                originalCogs: o.originalCogs !== null ? o.originalCogs.toFixed(6) : null,
                knownCogs: o.knownCogs.toFixed(6),
                costingStatus: o.costingStatus,
            })),
            adjustments: loaded.adjustments.map((a) => ({
                id: a.id.toString(),
                itemId: a.itemId.toString(),
                amount: a.amount.toFixed(6),
                kind: a.kind,
                reason: a.reason,
                postedAt: a.postedAt.toISOString(),
            })),
        };
    }
    /**
     * Read-only Inventory Valuation & Stock Alert Report (FR-REPORT-004, FR-REPORT-005, T36).
     * Redacts cost fields completely for unauthorized STAFF roles.
     */
    async getInventoryReport(tenant, query = {}) {
        const canReadCost = tenant.permissions.has(permissions_1.PERMISSIONS.COST_READ);
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.outletItemStock.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ item: { sku: "asc" } }, { id: "asc" }],
            include: {
                item: {
                    select: {
                        sku: true,
                        name: true,
                        itemType: true,
                        baseUnit: true,
                        isActive: true,
                    },
                },
            },
        }));
        const totals = (0, reports_helpers_1.summarizeInventoryReportTotals)(rows.map((r) => ({
            currentQty: r.currentQty.toFixed(6),
            reorderPointQty: r.reorderPointQty.toFixed(6),
            signedBookValue: r.signedBookValue.toFixed(6),
        })), canReadCost);
        const filtered = rows.filter((row) => {
            const qty = new domain_1.KalaDecimal(row.currentQty.toFixed(6));
            const reorder = new domain_1.KalaDecimal(row.reorderPointQty.toFixed(6));
            if (query.negativeOnly && !qty.lt(0)) {
                return false;
            }
            if (query.lowStockOnly) {
                const isLow = qty.gte(0) && (qty.eq(0) || (reorder.gt(0) && qty.lte(reorder)));
                if (!isLow)
                    return false;
            }
            return true;
        });
        const items = filtered.map((row) => (0, permissions_1.redactCostFields)({
            id: row.id.toString(),
            itemId: row.itemId.toString(),
            sku: row.item.sku,
            name: row.item.name,
            itemType: row.item.itemType,
            baseUnit: row.item.baseUnit,
            currentQty: row.currentQty.toFixed(6),
            reorderPointQty: row.reorderPointQty.toFixed(6),
            signedBookValue: row.signedBookValue.toFixed(6),
            avgUnitCost: row.avgUnitCost !== null ? row.avgUnitCost.toFixed(10) : null,
            lastKnownCost: row.lastKnownCost !== null ? row.lastKnownCost.toFixed(10) : null,
        }, tenant.permissions, ["signedBookValue", "avgUnitCost", "lastKnownCost"]));
        return {
            readOnly: true,
            outletId: tenant.outletId.toString(),
            totals,
            items,
        };
    }
    /**
     * Read-only What-If Cost Simulator (FR-COST-010, FR-COST-011, T36, T38).
     * Guaranteed ZERO writes to database, stock_movements, or recipes.
     */
    async simulateCost(tenant, input) {
        this.assertCostRead(tenant);
        const recipeId = BigInt(input.recipeId);
        const asOf = input.asOf ? new Date(input.asOf) : new Date();
        const loaded = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const targetRecipe = await tx.recipe.findUnique({
                where: { id: recipeId },
                include: {
                    outputItem: {
                        select: {
                            id: true,
                            sku: true,
                            name: true,
                            fulfillmentMode: true,
                            sellingPrice: true,
                        },
                    },
                    ingredients: { orderBy: { id: "asc" } },
                },
            });
            if (!targetRecipe) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Resep untuk simulasi tidak ditemukan.");
            }
            const [items, publishedRecipes, outletStocks, costRefs] = await Promise.all([
                tx.item.findMany({ select: { id: true, fulfillmentMode: true } }),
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
        const itemModes = new Map(loaded.items.map((item) => [item.id.toString(), item.fulfillmentMode]));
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
            mapDomainError(err);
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
        let simulation;
        try {
            simulation = (0, domain_1.simulateRecipeCost)({
                baselineInput: {
                    yieldQty: targetYieldQty,
                    leaves: resolution.leaves,
                    costBasisByItemId,
                    sellingPrice: loaded.targetRecipe.outputItem.sellingPrice !== null
                        ? loaded.targetRecipe.outputItem.sellingPrice.toFixed(2)
                        : null,
                },
                ...(input.sellingPriceOverride !== undefined
                    ? { sellingPriceOverride: input.sellingPriceOverride }
                    : {}),
                ingredientCostOverrides: input.ingredientCostOverrides,
            });
        }
        catch (err) {
            mapDomainError(err);
        }
        return {
            ...simulation,
            recipeId: loaded.targetRecipe.id.toString(),
            recipeVersion: loaded.targetRecipe.version,
            outputItemId: targetOutputId,
            outputItemSku: loaded.targetRecipe.outputItem.sku,
            outputItemName: loaded.targetRecipe.outputItem.name,
            asOf: asOf.toISOString(),
        };
    }
    /**
     * Formula-safe CSV report export (FR-REPORT-014, T36, T39).
     */
    async exportCsvReport(tenant, query) {
        const canReadCost = tenant.permissions.has(permissions_1.PERMISSIONS.COST_READ);
        if (query.type === "PROFITABILITY") {
            this.assertCostRead(tenant);
            const report = await this.getProfitabilityReport(tenant, {
                from: query.from,
                to: query.to,
                cutoffAt: query.cutoffAt,
                mode: "ADJUSTED",
            });
            const headers = [
                "order_id",
                "external_receipt_no",
                "source_system",
                "sold_at",
                "net_revenue",
                "original_cogs",
                "known_cogs",
                "costing_status",
            ];
            const rows = report.orders.map((o) => [
                o.id,
                o.externalReceiptNo ?? "",
                o.sourceSystem,
                o.soldAt,
                o.netRevenue,
                o.originalCogs ?? "",
                o.knownCogs,
                o.costingStatus,
            ]);
            return {
                filename: "kalastock-profitability.csv",
                contentType: "text/csv; charset=utf-8",
                csv: (0, domain_1.serializeFormulaSafeCsv)(headers, rows),
                rowCount: rows.length,
            };
        }
        if (query.type === "INVENTORY") {
            const inv = await this.getInventoryReport(tenant);
            const headers = canReadCost
                ? ["sku", "name", "base_unit", "current_qty", "reorder_point_qty", "signed_book_value", "avg_unit_cost"]
                : ["sku", "name", "base_unit", "current_qty", "reorder_point_qty"];
            const rows = inv.items.map((item) => canReadCost
                ? [
                    String(item["sku"] ?? ""),
                    String(item["name"] ?? ""),
                    String(item["baseUnit"] ?? ""),
                    String(item["currentQty"] ?? ""),
                    String(item["reorderPointQty"] ?? ""),
                    String(item["signedBookValue"] ?? ""),
                    item["avgUnitCost"] !== null && item["avgUnitCost"] !== undefined
                        ? String(item["avgUnitCost"])
                        : "",
                ]
                : [
                    String(item["sku"] ?? ""),
                    String(item["name"] ?? ""),
                    String(item["baseUnit"] ?? ""),
                    String(item["currentQty"] ?? ""),
                    String(item["reorderPointQty"] ?? ""),
                ]);
            return {
                filename: "kalastock-inventory.csv",
                contentType: "text/csv; charset=utf-8",
                csv: (0, domain_1.serializeFormulaSafeCsv)(headers, rows),
                rowCount: rows.length,
            };
        }
        // MOVEMENTS export
        const fromDate = query.from ? new Date(query.from) : undefined;
        const toDate = query.to ? new Date(query.to) : undefined;
        const movements = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.stockMovement.findMany({
            where: {
                outletId: tenant.outletId,
                ...(fromDate || toDate
                    ? {
                        effectiveAt: {
                            ...(fromDate ? { gte: fromDate } : {}),
                            ...(toDate ? { lte: toDate } : {}),
                        },
                    }
                    : {}),
            },
            orderBy: [{ id: "asc" }],
            take: 10000,
            include: {
                item: { select: { sku: true, name: true, baseUnit: true } },
            },
        }));
        const headers = canReadCost
            ? ["movement_id", "effective_at", "sku", "name", "movement_type", "qty_delta", "unit_cost_snapshot", "value_delta"]
            : ["movement_id", "effective_at", "sku", "name", "movement_type", "qty_delta"];
        const rows = movements.map((m) => canReadCost
            ? [
                m.id.toString(),
                m.effectiveAt.toISOString(),
                m.item.sku,
                m.item.name,
                m.movementType,
                m.qtyDelta.toFixed(6),
                m.unitCostSnapshot !== null ? m.unitCostSnapshot.toFixed(10) : "",
                m.valueDelta.toFixed(6),
            ]
            : [
                m.id.toString(),
                m.effectiveAt.toISOString(),
                m.item.sku,
                m.item.name,
                m.movementType,
                m.qtyDelta.toFixed(6),
            ]);
        return {
            filename: "kalastock-movements.csv",
            contentType: "text/csv; charset=utf-8",
            csv: (0, domain_1.serializeFormulaSafeCsv)(headers, rows),
            rowCount: rows.length,
        };
    }
};
exports.ReportsService = ReportsService;
exports.ReportsService = ReportsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ReportsService);
//# sourceMappingURL=reports.service.js.map