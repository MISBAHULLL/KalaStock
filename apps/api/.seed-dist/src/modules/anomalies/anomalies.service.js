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
exports.AnomaliesService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const anomalies_helpers_1 = require("./anomalies.helpers");
let AnomaliesService = class AnomaliesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listAnomalies(tenant, filters = {}) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.stockAnomaly.findMany({
            where: {
                outletId: tenant.outletId,
                ...(filters.investigationStatus
                    ? { investigationStatus: filters.investigationStatus }
                    : {}),
                ...(filters.itemId ? { itemId: BigInt(filters.itemId) } : {}),
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            include: {
                item: { select: { sku: true, name: true, baseUnit: true } },
                deficits: {
                    orderBy: [{ sequence: "asc" }, { id: "asc" }],
                    include: {
                        salesItemConsumption: { select: { costStatus: true } },
                        settlements: {
                            orderBy: { id: "asc" },
                            include: { costAdjustments: { select: { amount: true } } },
                        },
                    },
                },
            },
        }));
        return rows.map((row) => this.toView(row, tenant));
    }
    async investigateAnomaly(tenant, anomalyId, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        const updated = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const existing = await tx.stockAnomaly.findUnique({
                where: { id: anomalyId },
            });
            if (!existing || existing.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Record anomali stok tidak ditemukan.");
            }
            (0, anomalies_helpers_1.assertValidAnomalyTransition)(existing.investigationStatus, input.investigationStatus);
            const isResolving = input.investigationStatus === "RESOLVED";
            const resolvedAt = isResolving ? new Date() : existing.resolvedAt;
            const resolvedBy = isResolving ? tenant.userId : existing.resolvedBy;
            const nextRow = await tx.stockAnomaly.update({
                where: { id: anomalyId },
                data: {
                    investigationStatus: input.investigationStatus,
                    reason: input.reason,
                    resolvedAt,
                    resolvedBy,
                },
                include: {
                    item: { select: { sku: true, name: true, baseUnit: true } },
                    deficits: {
                        orderBy: [{ sequence: "asc" }, { id: "asc" }],
                        include: {
                            salesItemConsumption: { select: { costStatus: true } },
                            settlements: {
                                orderBy: { id: "asc" },
                                include: { costAdjustments: { select: { amount: true } } },
                            },
                        },
                    },
                },
            });
            await tx.auditLog.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    actorId: tenant.userId,
                    action: isResolving ? "ANOMALY_RESOLVED" : "ANOMALY_INVESTIGATED",
                    entityType: "stock_anomaly",
                    entityId: anomalyId,
                    previousState: {
                        investigationStatus: existing.investigationStatus,
                        reason: existing.reason,
                    },
                    newState: {
                        investigationStatus: nextRow.investigationStatus,
                        reason: nextRow.reason,
                        resolvedAt: nextRow.resolvedAt ? nextRow.resolvedAt.toISOString() : null,
                    },
                    reason: input.reason,
                    correlationId,
                },
            });
            return nextRow;
        });
        return this.toView(updated, tenant);
    }
    toView(row, tenant) {
        const { deficitStatus, costStatus } = (0, anomalies_helpers_1.deriveAnomalyAggregateStatuses)(row.deficits.map((d) => ({
            status: d.status,
            consumptionCostStatus: d.salesItemConsumption.costStatus,
        })));
        const canReadCost = tenant.permissions.has(permissions_1.PERMISSIONS.COST_READ);
        return {
            id: row.id.toString(),
            itemId: row.itemId.toString(),
            itemSku: row.item.sku,
            itemName: row.item.name,
            baseUnit: row.item.baseUnit,
            deficitStatus,
            costStatus,
            investigationStatus: row.investigationStatus,
            reason: row.reason,
            resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
            resolvedBy: row.resolvedBy ? row.resolvedBy.toString() : null,
            createdAt: row.createdAt.toISOString(),
            deficits: row.deficits.map((d) => {
                const mappedSettlements = d.settlements.map((s) => {
                    const adjAmount = s.costAdjustments[0] ? s.costAdjustments[0].amount.toFixed(6) : null;
                    return (0, permissions_1.redactCostFields)({
                        id: s.id.toString(),
                        receiptMovementId: s.receiptMovementId.toString(),
                        qty: s.qty.toFixed(6),
                        receiptValue: s.receiptValue.toFixed(6),
                        provisionalValue: s.provisionalValue.toFixed(6),
                        ...(canReadCost ? { costAdjustmentAmount: adjAmount } : {}),
                        postedAt: s.postedAt.toISOString(),
                    }, tenant.permissions, ["receiptValue", "provisionalValue"]);
                });
                return (0, permissions_1.redactCostFields)({
                    id: d.id.toString(),
                    salesItemConsumptionId: d.salesItemConsumptionId.toString(),
                    originalQty: d.originalQty.toFixed(6),
                    remainingQty: d.remainingQty.toFixed(6),
                    provisionalUnitCost: d.provisionalUnitCost
                        ? d.provisionalUnitCost.toFixed(10)
                        : null,
                    remainingProvisionalValue: d.remainingProvisionalValue.toFixed(6),
                    sequence: d.sequence.toString(),
                    status: d.status,
                    settlements: mappedSettlements,
                }, tenant.permissions, ["provisionalUnitCost", "remainingProvisionalValue"]);
            }),
        };
    }
};
exports.AnomaliesService = AnomaliesService;
exports.AnomaliesService = AnomaliesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AnomaliesService);
//# sourceMappingURL=anomalies.service.js.map