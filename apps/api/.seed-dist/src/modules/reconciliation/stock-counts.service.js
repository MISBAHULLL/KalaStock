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
exports.StockCountsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const reconciliation_helpers_1 = require("./reconciliation.helpers");
let StockCountsService = class StockCountsService {
    prisma;
    inventoryDomain;
    constructor(prisma, inventoryDomain) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
    }
    /**
     * Creates a Stock Opname session capturing exact `baselineQty` and `baselineVersion` (FR-COUNT-001..003).
     */
    async createSession(tenant, input) {
        const uniqueIds = Array.from(new Set(input.itemIds.map((id) => BigInt(id)))).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const validStocked = await tx.item.findMany({
                where: { id: { in: uniqueIds }, isActive: true, fulfillmentMode: "STOCKED" },
                select: { id: true },
            });
            if (validStocked.length !== uniqueIds.length) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Semua item opname harus aktif dan bertipe STOCKED.");
            }
            // Ensure balance rows exist before snapshotting baselines
            for (const itemId of uniqueIds) {
                await tx.$executeRaw `
          INSERT INTO outlet_item_stocks (
            organization_id, outlet_id, item_id, current_qty, signed_book_value, version, reorder_point_qty
          )
          VALUES (
            ${tenant.organizationId}, ${tenant.outletId}, ${itemId}, 0, 0, 0, 0
          )
          ON CONFLICT (outlet_id, item_id) DO NOTHING
        `;
            }
            const stocks = await tx.outletItemStock.findMany({
                where: { outletId: tenant.outletId, itemId: { in: uniqueIds } },
                select: { itemId: true, currentQty: true, version: true },
            });
            const stockByItem = new Map(stocks.map((s) => [s.itemId, s]));
            const header = await tx.stockCount.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    status: "DRAFT",
                },
            });
            await tx.stockCountItem.createMany({
                data: uniqueIds.map((itemId) => {
                    const st = stockByItem.get(itemId);
                    return {
                        organizationId: tenant.organizationId,
                        stockCountId: header.id,
                        itemId,
                        baselineQty: st.currentQty.toFixed(6),
                        baselineVersion: st.version,
                    };
                }),
            });
            return tx.stockCount.findUniqueOrThrow({
                where: { id: header.id },
                include: { items: { orderBy: { itemId: "asc" } } },
            });
        });
        return this.toView(created, tenant);
    }
    /**
     * Submits physical counts ("0" valid, blank invalid per T27) onto a DRAFT opname session.
     */
    async submitCounts(tenant, countId, input) {
        const updated = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const session = await tx.stockCount.findUnique({
                where: { id: countId },
                include: { items: true },
            });
            if (!session || session.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
            }
            if (session.status !== "DRAFT") {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Sesi opname yang sudah disetujui bersifat immutable.");
            }
            const itemRowByItemId = new Map(session.items.map((row) => [row.itemId, row]));
            for (const submission of input.items) {
                const target = itemRowByItemId.get(BigInt(submission.itemId));
                if (!target) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, `Item ${submission.itemId} tidak termasuk dalam sesi opname ini.`);
                }
                await tx.stockCountItem.update({
                    where: { id: target.id },
                    data: {
                        physicalQty: submission.physicalQty,
                        reason: submission.reason ?? null,
                        approvedUnitCost: submission.approvedUnitCost ?? null,
                    },
                });
            }
            return tx.stockCount.findUniqueOrThrow({
                where: { id: countId },
                include: { items: { orderBy: { itemId: "asc" } } },
            });
        });
        return this.toView(updated, tenant);
    }
    /**
     * Approves and posts a Stock Opname session atomically (FR-COUNT-008..011, T26, T27, T36):
     * - Requires `correction.approve` permission (T36)
     * - Rejects blank physical counts (T27) and missing cost basis on positive variances
     * - Enforces locked `baselineVersion === currentVersion` check (T27 -> 409 STOCK_COUNT_CONFLICT)
     * - Automatically settles negative stock deficits when positive adjustment occurs (FR-COUNT-011)
     */
    async approveAndPost(tenant, countId, idempotencyKey, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.CORRECTION_APPROVE)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin correction.approve diperlukan untuk menyetujui stock opname (T36).");
        }
        if (!idempotencyKey || idempotencyKey.trim().length === 0) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
        }
        const loaded = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const session = await tx.stockCount.findUnique({
                where: { id: countId },
                include: { items: { orderBy: { itemId: "asc" } } },
            });
            if (!session || session.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
            }
            const itemIds = session.items.map((i) => i.itemId);
            const stocks = await tx.outletItemStock.findMany({
                where: { outletId: tenant.outletId, itemId: { in: itemIds } },
                select: { itemId: true, avgUnitCost: true, lastKnownCost: true },
            });
            return { session, stocks };
        });
        if (loaded.session.status !== "DRAFT") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Sesi stock opname sudah diposting sebelumnya.");
        }
        const stockCostByItem = new Map(loaded.stocks.map((s) => [s.itemId, s]));
        const planInputs = loaded.session.items.map((row) => {
            const st = stockCostByItem.get(row.itemId);
            return {
                itemId: row.itemId,
                baselineQty: row.baselineQty.toFixed(6),
                baselineVersion: row.baselineVersion,
                physicalQty: row.physicalQty !== null ? row.physicalQty.toFixed(6) : null,
                approvedUnitCost: row.approvedUnitCost !== null ? row.approvedUnitCost.toFixed(10) : null,
                currentAvgUnitCost: st?.avgUnitCost ? st.avgUnitCost.toFixed(10) : null,
                lastKnownCost: st?.lastKnownCost ? st.lastKnownCost.toFixed(10) : null,
            };
        });
        const plan = (0, reconciliation_helpers_1.planStockCountAdjustments)(planInputs);
        const effectiveAt = new Date(input.effectiveAt);
        // Case A: Zero variance across all items (e.g., T26 after waste) -> verify versions under lock, NO ledger movement!
        if (plan.postingLines.length === 0) {
            const finalized = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
                const lockedIds = Array.from(plan.expectedVersions.keys()).sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
                const lockedRows = await tx.$queryRaw `
          SELECT item_id, version
          FROM outlet_item_stocks
          WHERE organization_id = ${tenant.organizationId}
            AND outlet_id = ${tenant.outletId}
            AND item_id IN (${client_1.Prisma.join(lockedIds)})
          ORDER BY outlet_id ASC, item_id ASC
          FOR UPDATE
        `;
                const versionByItem = new Map(lockedRows.map((r) => [r.item_id, BigInt(r.version)]));
                for (const [itemId, expectedVer] of plan.expectedVersions.entries()) {
                    if (versionByItem.get(itemId) !== expectedVer) {
                        throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.STOCK_COUNT_CONFLICT, `Saldo item ${itemId.toString()} berubah sejak baseline opname dibuat; harap lakukan recount (T27).`);
                    }
                }
                const updated = await tx.stockCount.updateMany({
                    where: { id: countId, status: "DRAFT" },
                    data: {
                        status: "POSTED",
                        approvedBy: tenant.userId,
                        approvedSnapshotHash: plan.snapshotHash,
                        inventoryTransactionId: null,
                    },
                });
                if (updated.count !== 1) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Sesi opname sudah disetujui sebelumnya.");
                }
                await tx.auditLog.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        actorId: tenant.userId,
                        action: "STOCK_COUNT_APPROVED",
                        entityType: "stock_count",
                        entityId: countId,
                        previousState: { status: "DRAFT" },
                        newState: {
                            status: "POSTED",
                            snapshotHash: plan.snapshotHash,
                            adjustmentsCount: 0,
                        },
                        reason: input.reason,
                        correlationId,
                    },
                });
                return tx.stockCount.findUniqueOrThrow({
                    where: { id: countId },
                    include: { items: { orderBy: { itemId: "asc" } } },
                });
            });
            return {
                session: this.toView(finalized, tenant),
                previews: plan.previews,
                posting: null,
            };
        }
        // Case B: Non-zero variances -> atomic posting via InventoryDomainService with expectedVersions guard!
        const posting = await this.inventoryDomain.postMovements(tenant, {
            operation: "STOCK_COUNT_APPROVAL",
            idempotencyKey: idempotencyKey.trim(),
            effectiveAt,
            lines: plan.postingLines,
            expectedVersions: plan.expectedVersions,
            beforeCommitHook: async (tx, inventoryTransactionId) => {
                const updated = await tx.stockCount.updateMany({
                    where: { id: countId, status: "DRAFT" },
                    data: {
                        status: "POSTED",
                        approvedBy: tenant.userId,
                        approvedSnapshotHash: plan.snapshotHash,
                        inventoryTransactionId,
                    },
                });
                if (updated.count !== 1) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Sesi stock opname sudah diposting sebelumnya.");
                }
                await tx.auditLog.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        actorId: tenant.userId,
                        action: "STOCK_COUNT_APPROVED",
                        entityType: "stock_count",
                        entityId: countId,
                        previousState: { status: "DRAFT" },
                        newState: {
                            status: "POSTED",
                            snapshotHash: plan.snapshotHash,
                            inventoryTransactionId: inventoryTransactionId.toString(),
                            adjustmentsCount: plan.postingLines.length,
                        },
                        reason: input.reason,
                        correlationId,
                    },
                });
            },
        });
        const refreshed = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.stockCount.findUniqueOrThrow({
            where: { id: countId },
            include: { items: { orderBy: { itemId: "asc" } } },
        }));
        return {
            session: this.toView(refreshed, tenant),
            previews: plan.previews,
            posting,
        };
    }
    async getSession(tenant, countId) {
        const row = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.stockCount.findUnique({
            where: { id: countId },
            include: { items: { orderBy: { itemId: "asc" } } },
        }));
        if (!row || row.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Sesi stock opname tidak ditemukan.");
        }
        return this.toView(row, tenant);
    }
    toView(row, tenant) {
        return {
            id: row.id.toString(),
            status: row.status,
            approvedBy: row.approvedBy ? row.approvedBy.toString() : null,
            approvedSnapshotHash: row.approvedSnapshotHash,
            inventoryTransactionId: row.inventoryTransactionId
                ? row.inventoryTransactionId.toString()
                : null,
            createdAt: row.createdAt.toISOString(),
            items: row.items.map((item) => (0, permissions_1.redactCostFields)({
                id: item.id.toString(),
                itemId: item.itemId.toString(),
                baselineQty: item.baselineQty.toFixed(6),
                baselineVersion: item.baselineVersion.toString(),
                physicalQty: item.physicalQty !== null ? item.physicalQty.toFixed(6) : null,
                reason: item.reason,
                approvedUnitCost: item.approvedUnitCost !== null ? item.approvedUnitCost.toFixed(10) : null,
            }, tenant.permissions, ["approvedUnitCost"])),
        };
    }
};
exports.StockCountsService = StockCountsService;
exports.StockCountsService = StockCountsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService])
], StockCountsService);
//# sourceMappingURL=stock-counts.service.js.map