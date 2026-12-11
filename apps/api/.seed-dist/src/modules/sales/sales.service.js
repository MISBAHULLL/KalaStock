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
exports.SalesService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const recipes_service_1 = require("../recipes/recipes.service");
const sales_helpers_1 = require("./sales.helpers");
function isPrismaUniqueViolation(err) {
    return typeof err === "object" && err !== null && err.code === "P2002";
}
let SalesService = class SalesService {
    prisma;
    inventoryDomain;
    recipesService;
    constructor(prisma, inventoryDomain, recipesService) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
        this.recipesService = recipesService;
    }
    /**
     * Posts a manual (or normalized POS) sale atomically (T08, T11, T15, T19, T21, T23, T24, T45):
     * - Validates duplicate canonical receipt key vs fingerprint (T17)
     * - Resolves event-time recipes at `soldAt` (T23) and stops at STOCKED boundaries (T08)
     * - Executes atomic `SALE_OUT` movements via InventoryDomainService (negative stock allowed for valid sales only!)
     * - Persists `sales_orders`, `sales_order_items`, `sales_item_consumptions`, `recipe_resolution_traces`,
     *   and whenever deficit > 0: `stock_anomalies` + `negative_stock_deficits` in the EXACT SAME transaction!
     */
    async postManualSale(tenant, idempotencyKey, input, options) {
        if (!idempotencyKey || idempotencyKey.trim().length === 0) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
        }
        const canonicalReceiptKey = (0, sales_helpers_1.buildCanonicalReceiptKey)(input.externalReceiptNo);
        const soldAt = new Date(input.soldAt);
        const fingerprint = (0, sales_helpers_1.computeReceiptFingerprint)({
            outletId: tenant.outletId,
            sourceSystem: input.sourceSystem,
            canonicalReceiptKey,
            soldAt,
            items: input.items,
        });
        // Validate line-level revenue & discounts upfront before acquiring DB locks
        const baseRevenue = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)(input.items, []);
        // 1. Check canonical receipt uniqueness / conflict before posting (T17)
        const existingByReceipt = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.salesOrder.findUnique({
            where: {
                outletId_sourceSystem_canonicalReceiptKey: {
                    outletId: tenant.outletId,
                    sourceSystem: input.sourceSystem,
                    canonicalReceiptKey,
                },
            },
            include: {
                items: {
                    orderBy: { id: "asc" },
                    include: { consumptions: { orderBy: { id: "asc" } } },
                },
            },
        }));
        if (existingByReceipt) {
            if (existingByReceipt.fingerprint !== fingerprint) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.RECEIPT_CONFLICT, `Struk ${canonicalReceiptKey} sudah pernah diposting dengan isi yang berbeda.`, { canonicalReceiptKey });
            }
            return {
                idempotentReplay: true,
                order: this.toView(existingByReceipt, tenant),
            };
        }
        // 2. Load active catalog items referenced by stock lines
        const referencedItemIds = Array.from(new Set(input.items
            .filter((l) => !l.isNonStock && Boolean(l.itemId))
            .map((l) => BigInt(l.itemId))));
        const catalogItems = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => referencedItemIds.length === 0
            ? Promise.resolve([])
            : tx.item.findMany({
                where: { id: { in: referencedItemIds }, isActive: true },
                select: { id: true, fulfillmentMode: true },
            }));
        const catalogById = new Map(catalogItems.map((i) => [i.id, i]));
        if (catalogById.size !== referencedItemIds.length) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua item penjualan stok harus valid dan berstatus aktif.");
        }
        // 3. Resolve event-time BOM at `soldAt` for every line (T08, T23, T45)
        const linePlans = [];
        const flatConsumptions = [];
        for (let idx = 0; idx < input.items.length; idx += 1) {
            const line = input.items[idx];
            if (line.isNonStock) {
                linePlans.push({
                    lineIndex: idx,
                    line,
                    itemId: null,
                    recipeId: null,
                    trace: [],
                    leaves: [],
                });
                continue;
            }
            const itemId = BigInt(line.itemId);
            const meta = catalogById.get(itemId);
            if (meta.fulfillmentMode === "STOCKED") {
                const qtyStr = (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(line.qtySold, "qtySold"), domain_1.QUANTITY_SCALE);
                const leaves = [{ itemId: itemId.toString(), qty: qtyStr }];
                linePlans.push({
                    lineIndex: idx,
                    line,
                    itemId,
                    recipeId: null,
                    trace: [],
                    leaves,
                });
                flatConsumptions.push({ lineIndex: idx, leafItemId: itemId, qty: qtyStr });
            }
            else {
                const resolution = await this.recipesService.resolveConsumptionAtEventTime(tenant, itemId, line.qtySold, soldAt);
                const rootRecipeId = resolution.trace[0] ? BigInt(resolution.trace[0].recipeId) : null;
                linePlans.push({
                    lineIndex: idx,
                    line,
                    itemId,
                    recipeId: rootRecipeId,
                    trace: resolution.trace,
                    leaves: resolution.leaves,
                });
                for (const leaf of resolution.leaves) {
                    flatConsumptions.push({
                        lineIndex: idx,
                        leafItemId: BigInt(leaf.itemId),
                        qty: leaf.qty,
                    });
                }
            }
        }
        // 4A. Non-stock-only receipt (T45): persist order directly with ZERO inventory movements
        if (flatConsumptions.length === 0) {
            try {
                const createdOrder = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
                    const orderHeader = await tx.salesOrder.create({
                        data: {
                            organizationId: tenant.organizationId,
                            outletId: tenant.outletId,
                            sourceSystem: input.sourceSystem,
                            externalReceiptNo: input.externalReceiptNo.trim(),
                            canonicalReceiptKey,
                            fingerprint,
                            soldAt,
                            postedAt: new Date(),
                            status: "POSTED",
                            costingStatus: "FINAL",
                            grossRevenue: baseRevenue.grossRevenue,
                            discount: baseRevenue.discount,
                            netRevenue: baseRevenue.netRevenue,
                            originalCogs: "0.000000",
                            knownCogs: "0.000000",
                            inventoryTransactionId: null,
                        },
                    });
                    await tx.salesOrderItem.createMany({
                        data: linePlans.map((plan) => ({
                            organizationId: tenant.organizationId,
                            salesOrderId: orderHeader.id,
                            itemId: null,
                            isNonStock: true,
                            qtySold: plan.line.qtySold,
                            unitPrice: plan.line.unitPrice,
                            discount: plan.line.discount,
                            recipeId: null,
                            originalCogs: "0.000000",
                        })),
                    });
                    if (options?.afterPersistHook) {
                        await options.afterPersistHook(tx);
                    }
                    return tx.salesOrder.findUniqueOrThrow({
                        where: { id: orderHeader.id },
                        include: {
                            items: {
                                orderBy: { id: "asc" },
                                include: { consumptions: { orderBy: { id: "asc" } } },
                            },
                        },
                    });
                });
                return { idempotentReplay: false, order: this.toView(createdOrder, tenant) };
            }
            catch (err) {
                if (isPrismaUniqueViolation(err)) {
                    const raced = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.salesOrder.findUnique({
                        where: {
                            outletId_sourceSystem_canonicalReceiptKey: {
                                outletId: tenant.outletId,
                                sourceSystem: input.sourceSystem,
                                canonicalReceiptKey,
                            },
                        },
                        include: {
                            items: {
                                orderBy: { id: "asc" },
                                include: { consumptions: { orderBy: { id: "asc" } } },
                            },
                        },
                    }));
                    if (raced && raced.fingerprint === fingerprint) {
                        return { idempotentReplay: true, order: this.toView(raced, tenant) };
                    }
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.RECEIPT_CONFLICT, `Struk ${canonicalReceiptKey} sudah pernah diposting dengan isi yang berbeda.`);
                }
                throw err;
            }
        }
        // 4B. Stock-consuming receipt: post atomically through InventoryDomainService (T11, T15, T19, T21)
        const postingLines = flatConsumptions.map((c) => ({
            itemId: c.leafItemId,
            direction: "SALE_OUT",
            movementType: "SALE_OUT",
            qty: c.qty,
        }));
        let createdOrderId = null;
        const posting = await this.inventoryDomain.postMovements(tenant, {
            operation: "SALE_POST",
            idempotencyKey: idempotencyKey.trim(),
            effectiveAt: soldAt,
            lines: postingLines,
            beforeCommitHook: async (tx, inventoryTransactionId, postedMovements) => {
                if (postedMovements.length !== flatConsumptions.length) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.INTERNAL_ERROR, "Jumlah movement SALE_OUT tidak cocok dengan rencana konsumsi penjualan.");
                }
                // Group posted movement allocations back to each sales order line
                const movementsByLine = new Map();
                const allConsumptionSnapshots = [];
                for (let i = 0; i < flatConsumptions.length; i += 1) {
                    const plan = flatConsumptions[i];
                    const mv = postedMovements[i];
                    const alloc = mv.saleAllocation;
                    if (!alloc) {
                        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.INTERNAL_ERROR, "Metadata alokasi biaya SALE_OUT tidak tersedia.");
                    }
                    allConsumptionSnapshots.push({
                        knownCost: alloc.knownCogs,
                        originalCost: alloc.originalCogs,
                        costStatus: alloc.costStatus,
                    });
                    const list = movementsByLine.get(plan.lineIndex) ?? [];
                    list.push({ plan, mv });
                    movementsByLine.set(plan.lineIndex, list);
                }
                const orderRollup = (0, sales_helpers_1.computeSalesOrderTotalsAndCostingStatus)(input.items, allConsumptionSnapshots);
                let orderHeader;
                try {
                    orderHeader = await tx.salesOrder.create({
                        data: {
                            organizationId: tenant.organizationId,
                            outletId: tenant.outletId,
                            sourceSystem: input.sourceSystem,
                            externalReceiptNo: input.externalReceiptNo.trim(),
                            canonicalReceiptKey,
                            fingerprint,
                            soldAt,
                            postedAt: new Date(),
                            status: "POSTED",
                            costingStatus: orderRollup.costingStatus,
                            grossRevenue: orderRollup.grossRevenue,
                            discount: orderRollup.discount,
                            netRevenue: orderRollup.netRevenue,
                            originalCogs: orderRollup.originalCogs,
                            knownCogs: orderRollup.knownCogs,
                            inventoryTransactionId,
                        },
                        select: { id: true },
                    });
                }
                catch (err) {
                    if (isPrismaUniqueViolation(err)) {
                        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.RECEIPT_CONFLICT, `Struk ${canonicalReceiptKey} sudah pernah diposting sebelumnya.`, { canonicalReceiptKey });
                    }
                    throw err;
                }
                createdOrderId = orderHeader.id;
                for (const plan of linePlans) {
                    const lineMovements = movementsByLine.get(plan.lineIndex) ?? [];
                    const lineSnapshots = lineMovements.map(({ mv }) => ({
                        knownCost: mv.saleAllocation.knownCogs,
                        originalCost: mv.saleAllocation.originalCogs,
                        costStatus: mv.saleAllocation.costStatus,
                    }));
                    const lineOriginalCogs = (0, sales_helpers_1.computeSalesOrderItemOriginalCogs)(lineSnapshots);
                    const orderItem = await tx.salesOrderItem.create({
                        data: {
                            organizationId: tenant.organizationId,
                            salesOrderId: orderHeader.id,
                            itemId: plan.itemId,
                            isNonStock: plan.line.isNonStock,
                            qtySold: plan.line.qtySold,
                            unitPrice: plan.line.unitPrice,
                            discount: plan.line.discount,
                            recipeId: plan.recipeId,
                            originalCogs: lineOriginalCogs,
                        },
                    });
                    if (plan.recipeId && plan.trace.length > 0) {
                        await tx.recipeResolutionTrace.create({
                            data: {
                                organizationId: tenant.organizationId,
                                salesOrderItemId: orderItem.id,
                                recipeId: plan.recipeId,
                                trace: [...plan.trace],
                            },
                        });
                    }
                    for (const { plan: leafPlan, mv } of lineMovements) {
                        const alloc = mv.saleAllocation;
                        const consumptionRow = await tx.salesItemConsumption.create({
                            data: {
                                organizationId: tenant.organizationId,
                                salesOrderItemId: orderItem.id,
                                itemId: leafPlan.leafItemId,
                                qty: leafPlan.qty,
                                coveredQty: alloc.coveredQty,
                                knownCost: alloc.knownCogs,
                                originalCost: alloc.originalCogs,
                                costStatus: alloc.costStatus,
                            },
                        });
                        if (alloc.deficitRecord !== null) {
                            const anomaly = await tx.stockAnomaly.create({
                                data: {
                                    organizationId: tenant.organizationId,
                                    outletId: tenant.outletId,
                                    itemId: leafPlan.leafItemId,
                                    investigationStatus: "OPEN",
                                },
                            });
                            await tx.negativeStockDeficit.create({
                                data: {
                                    organizationId: tenant.organizationId,
                                    outletId: tenant.outletId,
                                    itemId: leafPlan.leafItemId,
                                    salesItemConsumptionId: consumptionRow.id,
                                    stockAnomalyId: anomaly.id,
                                    originalQty: alloc.deficitRecord.originalQty,
                                    remainingQty: alloc.deficitRecord.remainingQty,
                                    provisionalUnitCost: alloc.deficitRecord.provisionalUnitCost,
                                    remainingProvisionalValue: alloc.deficitRecord.remainingProvisionalValue,
                                    sequence: BigInt(mv.sequence),
                                    status: "OPEN",
                                },
                            });
                        }
                    }
                }
                if (options?.afterPersistHook) {
                    await options.afterPersistHook(tx);
                }
            },
        });
        const persisted = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => createdOrderId !== null
            ? tx.salesOrder.findUniqueOrThrow({
                where: { id: createdOrderId },
                include: {
                    items: {
                        orderBy: { id: "asc" },
                        include: { consumptions: { orderBy: { id: "asc" } } },
                    },
                },
            })
            : tx.salesOrder.findFirstOrThrow({
                where: { inventoryTransactionId: BigInt(posting.inventoryTransactionId) },
                include: {
                    items: {
                        orderBy: { id: "asc" },
                        include: { consumptions: { orderBy: { id: "asc" } } },
                    },
                },
            }));
        return {
            idempotentReplay: posting.idempotentReplay,
            order: this.toView(persisted, tenant),
        };
    }
    async listSalesOrders(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.salesOrder.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ soldAt: "desc" }, { id: "desc" }],
            include: {
                items: {
                    orderBy: { id: "asc" },
                    include: { consumptions: { orderBy: { id: "asc" } } },
                },
            },
        }));
        return rows.map((row) => this.toView(row, tenant));
    }
    async getSalesOrderById(tenant, orderId) {
        const row = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.salesOrder.findUnique({
            where: { id: orderId },
            include: {
                items: {
                    orderBy: { id: "asc" },
                    include: { consumptions: { orderBy: { id: "asc" } } },
                },
            },
        }));
        if (!row || row.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
        }
        return this.toView(row, tenant);
    }
    toView(order, tenant) {
        const raw = {
            id: order.id.toString(),
            sourceSystem: order.sourceSystem,
            externalReceiptNo: order.externalReceiptNo,
            canonicalReceiptKey: order.canonicalReceiptKey,
            fingerprint: order.fingerprint,
            soldAt: order.soldAt.toISOString(),
            postedAt: order.postedAt ? order.postedAt.toISOString() : null,
            status: order.status,
            costingStatus: order.costingStatus,
            grossRevenue: order.grossRevenue.toFixed(2),
            discount: order.discount.toFixed(2),
            netRevenue: order.netRevenue.toFixed(2),
            originalCogs: order.originalCogs ? order.originalCogs.toFixed(6) : null,
            knownCogs: order.knownCogs.toFixed(6),
            inventoryTransactionId: order.inventoryTransactionId
                ? order.inventoryTransactionId.toString()
                : null,
            items: order.items.map((item) => (0, permissions_1.redactCostFields)({
                id: item.id.toString(),
                itemId: item.itemId ? item.itemId.toString() : null,
                isNonStock: item.isNonStock,
                qtySold: item.qtySold.toFixed(6),
                unitPrice: item.unitPrice.toFixed(2),
                discount: item.discount.toFixed(2),
                recipeId: item.recipeId ? item.recipeId.toString() : null,
                originalCogs: item.originalCogs ? item.originalCogs.toFixed(6) : null,
                consumptions: item.consumptions.map((c) => (0, permissions_1.redactCostFields)({
                    id: c.id.toString(),
                    itemId: c.itemId.toString(),
                    qty: c.qty.toFixed(6),
                    coveredQty: c.coveredQty.toFixed(6),
                    knownCost: c.knownCost.toFixed(6),
                    originalCost: c.originalCost ? c.originalCost.toFixed(6) : null,
                    costStatus: c.costStatus,
                }, tenant.permissions, ["knownCost", "originalCost"])),
            }, tenant.permissions, ["originalCogs"])),
        };
        return (0, permissions_1.redactCostFields)(raw, tenant.permissions, ["originalCogs", "knownCogs"]);
    }
};
exports.SalesService = SalesService;
exports.SalesService = SalesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService,
        recipes_service_1.RecipesService])
], SalesService);
//# sourceMappingURL=sales.service.js.map