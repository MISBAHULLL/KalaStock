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
exports.InventoryQueryService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_reconciliation_1 = require("./inventory-reconciliation");
let InventoryQueryService = class InventoryQueryService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Read-only ledger reconciliation check (FR-INV-012 / T40).
     * Flags any mismatch between `outlet_item_stocks` and `SUM(stock_movements)` without silent auto-repair.
     */
    async reconcileOutletLedger(tenant) {
        const { projections, ledgerRows } = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const stocks = await tx.outletItemStock.findMany({
                where: { outletId: tenant.outletId },
                select: { itemId: true, currentQty: true, signedBookValue: true },
            });
            const sums = await tx.$queryRaw `
          SELECT
            item_id,
            COALESCE(SUM(qty_delta), 0) AS sum_qty,
            COALESCE(SUM(value_delta), 0) AS sum_value
          FROM stock_movements
          WHERE organization_id = ${tenant.organizationId}
            AND outlet_id = ${tenant.outletId}
          GROUP BY item_id
        `;
            return { projections: stocks, ledgerRows: sums };
        });
        const projectionSnapshots = projections.map((p) => ({
            itemId: p.itemId,
            currentQty: p.currentQty.toFixed(6),
            signedBookValue: p.signedBookValue.toFixed(6),
        }));
        const ledgerSnapshots = ledgerRows.map((r) => ({
            itemId: r.item_id,
            sumQtyDelta: r.sum_qty.toFixed(6),
            sumValueDelta: r.sum_value.toFixed(6),
        }));
        const discrepancies = (0, inventory_reconciliation_1.detectLedgerDiscrepancies)(projectionSnapshots, ledgerSnapshots);
        const uniqueItemCount = new Set([
            ...projectionSnapshots.map((p) => p.itemId),
            ...ledgerSnapshots.map((l) => l.itemId),
        ]).size;
        return {
            outletId: tenant.outletId.toString(),
            checkedItems: uniqueItemCount,
            isConsistent: discrepancies.length === 0,
            discrepancies,
        };
    }
    async listBalances(tenant, options = {}) {
        const limit = Math.min(Math.max(options.limit ?? contracts_1.DEFAULT_PAGE_LIMIT, 1), contracts_1.MAX_PAGE_LIMIT);
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.outletItemStock.findMany({
            where: {
                outletId: tenant.outletId,
                ...(options.cursor !== undefined ? { id: { gt: options.cursor } } : {}),
            },
            orderBy: { id: "asc" },
            take: limit + 1,
            include: {
                item: { select: { sku: true, name: true, baseUnit: true } },
            },
        }));
        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? pageRows[pageRows.length - 1].id.toString() : null;
        const items = pageRows.map((row) => (0, permissions_1.redactCostFields)({
            id: row.id.toString(),
            itemId: row.itemId.toString(),
            sku: row.item.sku,
            name: row.item.name,
            baseUnit: row.item.baseUnit,
            currentQty: row.currentQty.toFixed(6),
            reorderPointQty: row.reorderPointQty.toFixed(6),
            targetStockQty: row.targetStockQty ? row.targetStockQty.toFixed(6) : null,
            version: row.version.toString(),
            signedBookValue: row.signedBookValue.toFixed(6),
            avgUnitCost: row.avgUnitCost ? row.avgUnitCost.toFixed(10) : null,
            lastKnownCost: row.lastKnownCost ? row.lastKnownCost.toFixed(10) : null,
        }, tenant.permissions, ["signedBookValue", "avgUnitCost", "lastKnownCost"]));
        return { items, nextCursor };
    }
    async listMovements(tenant, options = {}) {
        const limit = Math.min(Math.max(options.limit ?? contracts_1.DEFAULT_PAGE_LIMIT, 1), contracts_1.MAX_PAGE_LIMIT);
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.stockMovement.findMany({
            where: {
                outletId: tenant.outletId,
                ...(options.itemId !== undefined ? { itemId: options.itemId } : {}),
                ...(options.cursor !== undefined ? { id: { lt: options.cursor } } : {}),
            },
            orderBy: { id: "desc" },
            take: limit + 1,
            include: {
                item: { select: { sku: true, name: true, baseUnit: true } },
            },
        }));
        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? pageRows[pageRows.length - 1].id.toString() : null;
        const items = pageRows.map((row) => (0, permissions_1.redactCostFields)({
            id: row.id.toString(),
            itemId: row.itemId.toString(),
            sku: row.item.sku,
            name: row.item.name,
            baseUnit: row.item.baseUnit,
            inventoryTransactionId: row.inventoryTransactionId.toString(),
            movementType: row.movementType,
            qtyDelta: row.qtyDelta.toFixed(6),
            balanceAfter: row.balanceAfter.toFixed(6),
            costStatus: row.costStatus,
            sequence: row.sequence.toString(),
            effectiveAt: row.effectiveAt.toISOString(),
            postedAt: row.postedAt.toISOString(),
            valueDelta: row.valueDelta.toFixed(6),
            valueAfter: row.valueAfter.toFixed(6),
            unitCostSnapshot: row.unitCostSnapshot ? row.unitCostSnapshot.toFixed(10) : null,
        }, tenant.permissions, ["valueDelta", "valueAfter", "unitCostSnapshot"]));
        return { items, nextCursor };
    }
};
exports.InventoryQueryService = InventoryQueryService;
exports.InventoryQueryService = InventoryQueryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], InventoryQueryService);
//# sourceMappingURL=inventory-query.service.js.map