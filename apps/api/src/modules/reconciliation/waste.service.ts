import { Injectable } from "@nestjs/common";
import { ERROR_CODES, type CreateWasteRecordRequest } from "@kalastock/contracts";
import { parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal } from "@kalastock/domain";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
import { buildWastePostingLines, type WasteLeafRequirement } from "./reconciliation.helpers";

export interface WasteRecordView {
  readonly id: string;
  readonly itemId: string;
  readonly qty: string;
  readonly reason: string;
  readonly notes: string | null;
  readonly effectiveAt: string;
  readonly status: string;
  readonly inventoryTransactionId: string | null;
}

export interface PostWasteRecordResult {
  readonly record: WasteRecordView;
  readonly posting: PostInventoryResult;
}

@Injectable()
export class WasteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
    private readonly recipesService: RecipesService,
  ) {}

  /**
   * Posts a waste or internal-use record atomically (FR-WASTE-001..009, T26):
   * - STOCKED item -> direct WASTE_OUT / INTERNAL_USE_OUT
   * - MAKE_TO_ORDER item -> expands published recipe at `effectiveAt` into STOCKED leaves (FR-WASTE-006)
   * - Never creates negative stock (FR-WASTE-005 -> 422 INSUFFICIENT_STOCK)
   */
  async postWasteRecord(
    tenant: TenantContext,
    idempotencyKey: string,
    input: CreateWasteRecordRequest,
  ): Promise<PostWasteRecordResult> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    const itemId = BigInt(input.itemId);
    const effectiveAt = new Date(input.effectiveAt);

    const item = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.item.findUnique({
        where: { id: itemId },
        select: { id: true, fulfillmentMode: true, isActive: true },
      }),
    );

    if (!item || !item.isActive) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Item waste tidak ditemukan atau nonaktif.");
    }

    let leaves: WasteLeafRequirement[];
    if (item.fulfillmentMode === "STOCKED") {
      leaves = [
        {
          itemId,
          qty: quantizeDecimal(parseStrictDecimal(input.qty, "qty"), QUANTITY_SCALE),
        },
      ];
    } else {
      const resolved = await this.recipesService.resolveConsumptionAtEventTime(
        tenant,
        itemId,
        input.qty,
        effectiveAt,
      );
      leaves = resolved.leaves.map((leaf) => ({
        itemId: BigInt(leaf.itemId),
        qty: leaf.qty,
      }));
    }

    const postingLines = buildWastePostingLines(input.reason, leaves);
    let createdId: bigint | null = null;

    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: input.reason === "INTERNAL_USE" ? "INTERNAL_USE_POST" : "WASTE_POST",
      idempotencyKey: idempotencyKey.trim(),
      effectiveAt,
      lines: postingLines,
      beforeCommitHook: async (tx, inventoryTransactionId) => {
        const created = await tx.wasteRecord.create({
          data: {
            organizationId: tenant.organizationId,
            outletId: tenant.outletId,
            itemId,
            qty: input.qty,
            reason: input.reason,
            notes: input.notes ?? null,
            effectiveAt,
            status: "POSTED",
            inventoryTransactionId,
          },
          select: { id: true },
        });
        createdId = created.id;
      },
    });

    const persisted = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      createdId !== null
        ? tx.wasteRecord.findUniqueOrThrow({ where: { id: createdId } })
        : tx.wasteRecord.findFirstOrThrow({
            where: { inventoryTransactionId: BigInt(posting.inventoryTransactionId) },
          }),
    );

    return {
      record: this.toView(persisted),
      posting,
    };
  }

  async listWasteRecords(tenant: TenantContext): Promise<readonly WasteRecordView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.wasteRecord.findMany({
        where: { outletId: tenant.outletId },
        orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
      }),
    );
    return rows.map((row) => this.toView(row));
  }

  private toView(row: {
    id: bigint;
    itemId: bigint;
    qty: { toFixed(dp: number): string };
    reason: string;
    notes: string | null;
    effectiveAt: Date;
    status: string;
    inventoryTransactionId: bigint | null;
  }): WasteRecordView {
    return {
      id: row.id.toString(),
      itemId: row.itemId.toString(),
      qty: row.qty.toFixed(6),
      reason: row.reason,
      notes: row.notes,
      effectiveAt: row.effectiveAt.toISOString(),
      status: row.status,
      inventoryTransactionId: row.inventoryTransactionId
        ? row.inventoryTransactionId.toString()
        : null,
    };
  }
}
