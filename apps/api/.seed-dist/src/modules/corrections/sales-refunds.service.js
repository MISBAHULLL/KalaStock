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
exports.SalesRefundsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const corrections_helpers_1 = require("./corrections.helpers");
let SalesRefundsService = class SalesRefundsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    /**
     * Records a revenue-only refund after preparation (T28 / PRD §7):
     * - Adjusts effective net revenue via `sales_refunds`
     * - NEVER returns stock to inventory or mutates `stock_movements` / `original_cogs`
     * - Appends immutable `audit_logs` record atomically
     */
    async postRefund(tenant, salesOrderId, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        const result = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            // Serialize concurrent refunds on the same sales order via row lock
            const lockedOrders = await tx.$queryRaw `
        SELECT id, outlet_id, status, net_revenue
        FROM sales_orders
        WHERE organization_id = ${tenant.organizationId}
          AND id = ${salesOrderId}
        FOR UPDATE
      `;
            const order = lockedOrders[0];
            if (!order || order.outlet_id !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
            }
            if (order.status !== "POSTED") {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Hanya transaksi penjualan berstatus POSTED yang dapat di-refund.");
            }
            const existingRefunds = await tx.salesRefund.findMany({
                where: { salesOrderId },
                select: { amount: true },
            });
            let alreadyRefundedAcc = new domain_1.KalaDecimal(0);
            for (const r of existingRefunds) {
                alreadyRefundedAcc = alreadyRefundedAcc.plus(new domain_1.KalaDecimal(r.amount.toFixed(2)));
            }
            const alreadyRefundedStr = (0, domain_1.quantizeDecimal)(alreadyRefundedAcc, domain_1.DISPLAY_AMOUNT_SCALE);
            const totals = (0, corrections_helpers_1.validateSalesRefundAmount)(order.net_revenue.toFixed(2), alreadyRefundedStr, input.amount);
            const postedAt = new Date();
            const created = await tx.salesRefund.create({
                data: {
                    organizationId: tenant.organizationId,
                    salesOrderId,
                    amount: totals.refundAmount,
                    reason: input.reason,
                    actorId: tenant.userId,
                    postedAt,
                },
            });
            await tx.auditLog.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    actorId: tenant.userId,
                    action: "SALES_REFUND_POSTED",
                    entityType: "sales_refund",
                    entityId: created.id,
                    previousState: {
                        salesOrderId: salesOrderId.toString(),
                        totalRefunded: alreadyRefundedStr,
                    },
                    newState: {
                        salesOrderId: salesOrderId.toString(),
                        refundAmount: totals.refundAmount,
                        totalRefunded: totals.totalRefundedAfter,
                        effectiveNetRevenue: totals.effectiveNetRevenueAfterRefunds,
                        inventoryReturned: false,
                    },
                    reason: input.reason,
                    correlationId,
                },
            });
            return { created, totals };
        });
        return {
            refund: {
                id: result.created.id.toString(),
                salesOrderId: result.created.salesOrderId.toString(),
                amount: result.created.amount.toFixed(2),
                reason: result.created.reason,
                actorId: result.created.actorId.toString(),
                postedAt: result.created.postedAt.toISOString(),
            },
            totalRefunded: result.totals.totalRefundedAfter,
            effectiveNetRevenueAfterRefunds: result.totals.effectiveNetRevenueAfterRefunds,
            inventoryReturned: false,
        };
    }
    async listRefunds(tenant, salesOrderId) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const order = await tx.salesOrder.findUnique({
                where: { id: salesOrderId },
                select: { id: true, outletId: true },
            });
            if (!order || order.outletId !== tenant.outletId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
            }
            return tx.salesRefund.findMany({
                where: { salesOrderId },
                orderBy: { id: "asc" },
            });
        });
        return rows.map((r) => ({
            id: r.id.toString(),
            salesOrderId: r.salesOrderId.toString(),
            amount: r.amount.toFixed(2),
            reason: r.reason,
            actorId: r.actorId.toString(),
            postedAt: r.postedAt.toISOString(),
        }));
    }
};
exports.SalesRefundsService = SalesRefundsService;
exports.SalesRefundsService = SalesRefundsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SalesRefundsService);
//# sourceMappingURL=sales-refunds.service.js.map