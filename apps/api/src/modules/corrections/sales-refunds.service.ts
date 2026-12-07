import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { ERROR_CODES, type CreateSalesRefundRequest } from "@kalastock/contracts";
import { KalaDecimal, quantizeDecimal, DISPLAY_AMOUNT_SCALE } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import { validateSalesRefundAmount } from "./corrections.helpers";

export interface SalesRefundView {
  readonly id: string;
  readonly salesOrderId: string;
  readonly amount: string;
  readonly reason: string;
  readonly actorId: string;
  readonly postedAt: string;
}

export interface PostSalesRefundResult {
  readonly refund: SalesRefundView;
  readonly totalRefunded: string;
  readonly effectiveNetRevenueAfterRefunds: string;
  readonly inventoryReturned: false;
}

@Injectable()
export class SalesRefundsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records a revenue-only refund after preparation (T28 / PRD §7):
   * - Adjusts effective net revenue via `sales_refunds`
   * - NEVER returns stock to inventory or mutates `stock_movements` / `original_cogs`
   * - Appends immutable `audit_logs` record atomically
   */
  async postRefund(
    tenant: TenantContext,
    salesOrderId: bigint,
    input: CreateSalesRefundRequest,
    correlationId: string = randomUUID(),
  ): Promise<PostSalesRefundResult> {
    const result = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      // Serialize concurrent refunds on the same sales order via row lock
      const lockedOrders = await tx.$queryRaw<
        Array<{ id: bigint; outlet_id: bigint; status: string; net_revenue: Prisma.Decimal }>
      >`
        SELECT id, outlet_id, status, net_revenue
        FROM sales_orders
        WHERE organization_id = ${tenant.organizationId}
          AND id = ${salesOrderId}
        FOR UPDATE
      `;

      const order = lockedOrders[0];
      if (!order || order.outlet_id !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
      }
      if (order.status !== "POSTED") {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Hanya transaksi penjualan berstatus POSTED yang dapat di-refund.",
        );
      }

      const existingRefunds = await tx.salesRefund.findMany({
        where: { salesOrderId },
        select: { amount: true },
      });

      let alreadyRefundedAcc = new KalaDecimal(0);
      for (const r of existingRefunds) {
        alreadyRefundedAcc = alreadyRefundedAcc.plus(new KalaDecimal(r.amount.toFixed(2)));
      }
      const alreadyRefundedStr = quantizeDecimal(alreadyRefundedAcc, DISPLAY_AMOUNT_SCALE);

      const totals = validateSalesRefundAmount(
        order.net_revenue.toFixed(2),
        alreadyRefundedStr,
        input.amount,
      );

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
          } as Prisma.InputJsonValue,
          newState: {
            salesOrderId: salesOrderId.toString(),
            refundAmount: totals.refundAmount,
            totalRefunded: totals.totalRefundedAfter,
            effectiveNetRevenue: totals.effectiveNetRevenueAfterRefunds,
            inventoryReturned: false,
          } as Prisma.InputJsonValue,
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

  async listRefunds(tenant: TenantContext, salesOrderId: bigint): Promise<readonly SalesRefundView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const order = await tx.salesOrder.findUnique({
        where: { id: salesOrderId },
        select: { id: true, outletId: true },
      });
      if (!order || order.outletId !== tenant.outletId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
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
}
