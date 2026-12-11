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
exports.CorrectionsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const corrections_helpers_1 = require("./corrections.helpers");
let CorrectionsService = class CorrectionsService {
    prisma;
    inventoryDomain;
    constructor(prisma, inventoryDomain) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
    }
    /**
     * Creates a correction request for a posted inventory transaction (FR-ADJ-001..004, T29):
     * - Evaluates downstream settlement & movement impact
     * - Routes unsafe reversals directly to `MANUAL_REVIEW_REQUIRED` with ZERO mutation (T29)
     */
    async createRequest(tenant, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        const originalTxId = BigInt(input.originalTransactionId);
        const safety = await this.assessTransactionSafety(tenant, originalTxId);
        const targetStatus = safety.isSafe ? "PENDING" : "MANUAL_REVIEW_REQUIRED";
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const reqRow = await tx.correctionRequest.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    originalTransactionId: originalTxId,
                    status: targetStatus,
                    reason: input.reason,
                    requestedBy: tenant.userId,
                },
            });
            await tx.auditLog.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    actorId: tenant.userId,
                    action: safety.isSafe
                        ? "CORRECTION_REQUESTED"
                        : "CORRECTION_ROUTED_TO_MANUAL_REVIEW",
                    entityType: "correction_request",
                    entityId: reqRow.id,
                    previousState: { originalTransactionId: originalTxId.toString() },
                    newState: {
                        status: targetStatus,
                        isSafe: safety.isSafe,
                        blockingReasons: [...safety.blockingReasons],
                    },
                    reason: input.reason,
                    correlationId,
                },
            });
            return reqRow;
        });
        return {
            request: this.toView(created),
            isSafe: safety.isSafe,
            blockingReasons: safety.blockingReasons,
            plannedMovementCount: safety.compensatingLines.length,
        };
    }
    /**
     * Approves and posts compensating reversal movements (FR-ADJ-005..009, T29, T36, T40):
     * - Requires `correction.approve` permission (T36)
     * - Freshly re-evaluates downstream safety: if unsafe (e.g. settled after request),
     *   routes to `MANUAL_REVIEW_REQUIRED`, makes ZERO mutation, and throws 422 ADJUSTMENT_REVIEW_REQUIRED (T29)!
     * - If safe, appends linked compensating movements (`reversal_of_id`) preserving original ledger rows (FR-ADJ-006/007).
     */
    async approveRequest(tenant, requestId, idempotencyKey, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.CORRECTION_APPROVE)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin correction.approve diperlukan untuk menyetujui koreksi transaksi (T36).");
        }
        if (!idempotencyKey || idempotencyKey.trim().length === 0) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
        }
        const existing = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.correctionRequest.findUnique({ where: { id: requestId } }));
        if (!existing || existing.outletId !== tenant.outletId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Permintaan koreksi tidak ditemukan.");
        }
        if (existing.status === "POSTED") {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Permintaan koreksi sudah diposting sebelumnya.");
        }
        const safety = await this.assessTransactionSafety(tenant, existing.originalTransactionId);
        if (!safety.isSafe) {
            await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
                await tx.correctionRequest.update({
                    where: { id: requestId },
                    data: { status: "MANUAL_REVIEW_REQUIRED" },
                });
                await tx.auditLog.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        actorId: tenant.userId,
                        action: "CORRECTION_BLOCKED_UNSAFE_REVERSAL",
                        entityType: "correction_request",
                        entityId: requestId,
                        previousState: { status: existing.status },
                        newState: {
                            status: "MANUAL_REVIEW_REQUIRED",
                            blockingReasons: [...safety.blockingReasons],
                        },
                        reason: input.approvalNotes ?? existing.reason,
                        correlationId,
                    },
                });
            });
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.ADJUSTMENT_REVIEW_REQUIRED, "Reversal otomatis diblokir karena berdampak ke transaksi/settlement hilir; dialihkan ke manual review tanpa mutasi stok (T29).", {
                requestId: requestId.toString(),
                blockingReasons: [...safety.blockingReasons],
            });
        }
        const snapshotHash = (0, corrections_helpers_1.computeCorrectionSnapshotHash)(existing.originalTransactionId, safety.compensatingLines);
        const posting = await this.inventoryDomain.postMovements(tenant, {
            operation: "CORRECTION_REVERSAL",
            idempotencyKey: idempotencyKey.trim(),
            effectiveAt: new Date(input.effectiveAt),
            lines: safety.compensatingLines,
            beforeCommitHook: async (tx, inventoryTransactionId) => {
                const updated = await tx.correctionRequest.updateMany({
                    where: { id: requestId, status: "PENDING" },
                    data: {
                        status: "POSTED",
                        approvedBy: tenant.userId,
                        approvedSnapshotHash: snapshotHash,
                        correctionTransactionId: inventoryTransactionId,
                    },
                });
                if (updated.count !== 1) {
                    throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, "Permintaan koreksi tidak lagi berstatus PENDING.");
                }
                await tx.auditLog.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        actorId: tenant.userId,
                        action: "CORRECTION_APPROVED",
                        entityType: "correction_request",
                        entityId: requestId,
                        previousState: { status: "PENDING" },
                        newState: {
                            status: "POSTED",
                            correctionTransactionId: inventoryTransactionId.toString(),
                            snapshotHash,
                        },
                        reason: input.approvalNotes ?? existing.reason,
                        correlationId,
                    },
                });
            },
        });
        const refreshed = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.correctionRequest.findUniqueOrThrow({ where: { id: requestId } }));
        return {
            request: this.toView(refreshed),
            posting,
        };
    }
    async listRequests(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.correctionRequest.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        }));
        return rows.map((r) => this.toView(r));
    }
    async assessTransactionSafety(tenant, originalTransactionId) {
        return (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const origTx = await tx.inventoryTransaction.findUnique({
                where: { id: originalTransactionId },
                include: { stockMovements: { orderBy: { id: "asc" } } },
            });
            if (!origTx || origTx.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Transaksi persediaan tidak ditemukan.");
            }
            const movementIds = origTx.stockMovements.map((m) => m.id);
            const [existingReversalCount, postedCorrectionCount, settlementAsReceiptCount, saleOrders] = await Promise.all([
                movementIds.length === 0
                    ? Promise.resolve(0)
                    : tx.stockMovement.count({
                        where: { reversalOfId: { in: movementIds } },
                    }),
                tx.correctionRequest.count({
                    where: { originalTransactionId, status: "POSTED" },
                }),
                movementIds.length === 0
                    ? Promise.resolve(0)
                    : tx.negativeStockSettlement.count({
                        where: { receiptMovementId: { in: movementIds } },
                    }),
                tx.salesOrder.findMany({
                    where: { inventoryTransactionId: originalTransactionId },
                    select: {
                        items: {
                            select: {
                                consumptions: {
                                    select: {
                                        deficits: { select: { id: true } },
                                    },
                                },
                            },
                        },
                    },
                }),
            ]);
            const hasDeficitOrSettlementAsSale = saleOrders.some((o) => o.items.some((i) => i.consumptions.some((c) => c.deficits.length > 0)));
            const movementModels = [];
            for (const m of origTx.stockMovements) {
                const laterCount = await tx.stockMovement.count({
                    where: {
                        outletId: tenant.outletId,
                        itemId: m.itemId,
                        sequence: { gt: m.sequence },
                    },
                });
                movementModels.push({
                    id: m.id,
                    itemId: m.itemId,
                    movementType: m.movementType,
                    qtyDelta: m.qtyDelta.toFixed(6),
                    valueDelta: m.valueDelta.toFixed(6),
                    sequence: m.sequence,
                    hasSubsequentMovementsOnItem: laterCount > 0,
                });
            }
            return (0, corrections_helpers_1.evaluateReversalSafety)({
                originalTransactionId,
                movements: movementModels,
                alreadyReversed: existingReversalCount > 0 || postedCorrectionCount > 0,
                hasSettlementAsReceipt: settlementAsReceiptCount > 0,
                hasDeficitOrSettlementAsSale,
            });
        });
    }
    toView(row) {
        return {
            id: row.id.toString(),
            originalTransactionId: row.originalTransactionId.toString(),
            status: row.status,
            reason: row.reason,
            requestedBy: row.requestedBy.toString(),
            approvedBy: row.approvedBy ? row.approvedBy.toString() : null,
            approvedSnapshotHash: row.approvedSnapshotHash,
            correctionTransactionId: row.correctionTransactionId
                ? row.correctionTransactionId.toString()
                : null,
            createdAt: row.createdAt.toISOString(),
        };
    }
};
exports.CorrectionsService = CorrectionsService;
exports.CorrectionsService = CorrectionsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService])
], CorrectionsService);
//# sourceMappingURL=corrections.service.js.map