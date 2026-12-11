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
exports.PurchasesService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const purchasing_helpers_1 = require("./purchasing.helpers");
let PurchasesService = class PurchasesService {
    prisma;
    inventoryDomain;
    constructor(prisma, inventoryDomain) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
    }
    async createDraft(tenant, input) {
        const itemIds = Array.from(new Set(input.lines.map((l) => BigInt(l.itemId))));
        const convIds = Array.from(new Set(input.lines
            .map((l) => l.unitConversionId)
            .filter((id) => typeof id === "string" && id.length > 0)
            .map((id) => BigInt(id))));
        const { created, warnings } = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            let resolvedSupplierName = input.supplierName ?? null;
            const supplierId = input.supplierId ? BigInt(input.supplierId) : null;
            if (supplierId !== null) {
                const supplier = await tx.supplier.findUnique({
                    where: { id: supplierId },
                    select: { id: true, name: true },
                });
                if (!supplier) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Supplier tidak ditemukan.");
                }
                resolvedSupplierName = resolvedSupplierName ?? supplier.name;
            }
            const dbItems = await tx.item.findMany({
                where: { id: { in: itemIds } },
                select: { id: true, baseUnit: true, fulfillmentMode: true, isActive: true },
            });
            const itemMap = new Map(dbItems.map((i) => [
                i.id,
                {
                    id: i.id,
                    baseUnit: i.baseUnit,
                    fulfillmentMode: i.fulfillmentMode,
                    isActive: i.isActive,
                },
            ]));
            const dbConversions = convIds.length > 0
                ? await tx.itemUnitConversion.findMany({
                    where: { id: { in: convIds } },
                    select: { id: true, itemId: true, toBaseMultiplier: true, isActive: true },
                })
                : [];
            const conversionMap = new Map(dbConversions.map((c) => [
                c.id,
                {
                    id: c.id,
                    itemId: c.itemId,
                    toBaseMultiplier: c.toBaseMultiplier.toFixed(6),
                    isActive: c.isActive,
                },
            ]));
            const resolvedLines = (0, purchasing_helpers_1.buildPurchaseDraftLines)(input.lines, itemMap, conversionMap);
            // FR-PUR-011: Duplicate invoice warning (warning, not unconditional rejection).
            const draftWarnings = [];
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
        });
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
            items: created.items.map((item) => (0, permissions_1.redactCostFields)({
                id: item.id.toString(),
                itemId: item.itemId.toString(),
                unitConversionId: item.unitConversionId ? item.unitConversionId.toString() : null,
                conversionSnapshot: item.conversionSnapshot.toFixed(6),
                qtyPurchased: item.qtyPurchased.toFixed(6),
                baseQtyAdded: item.baseQtyAdded.toFixed(6),
                totalCost: item.totalCost.toFixed(6),
            }, tenant.permissions, ["totalCost"])),
            warnings,
        };
    }
    async postReceipt(tenant, purchaseId, idempotencyKey) {
        const purchase = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.purchase.findUnique({
            where: { id: purchaseId },
            include: { items: { orderBy: { id: "asc" } } },
        }));
        if (!purchase || purchase.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Draft pembelian tidak ditemukan.");
        }
        if (purchase.status === "CANCELLED") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Pembelian yang dibatalkan tidak dapat diposting.");
        }
        const lines = purchase.items.map((line) => ({
            itemId: line.itemId,
            direction: "IN",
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
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Pembelian ini sudah pernah diposting.");
                }
            },
        });
        return {
            purchaseId: purchase.id.toString(),
            status: "POSTED",
            posting,
        };
    }
    async listPurchases(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.purchase.findMany({
            where: { outletId: tenant.outletId },
            orderBy: { id: "desc" },
            include: { items: { orderBy: { id: "asc" } } },
        }));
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
            items: row.items.map((item) => (0, permissions_1.redactCostFields)({
                id: item.id.toString(),
                itemId: item.itemId.toString(),
                unitConversionId: item.unitConversionId ? item.unitConversionId.toString() : null,
                conversionSnapshot: item.conversionSnapshot.toFixed(6),
                qtyPurchased: item.qtyPurchased.toFixed(6),
                baseQtyAdded: item.baseQtyAdded.toFixed(6),
                totalCost: item.totalCost.toFixed(6),
            }, tenant.permissions, ["totalCost"])),
            warnings: [],
        }));
    }
};
exports.PurchasesService = PurchasesService;
exports.PurchasesService = PurchasesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService])
], PurchasesService);
//# sourceMappingURL=purchases.service.js.map