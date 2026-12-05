import { Injectable } from "@nestjs/common";
import type { PostOpeningBalanceRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type PostInventoryResult,
} from "../inventory/inventory-domain.service";
import { buildOpeningBalanceLines } from "./purchasing.helpers";

@Injectable()
export class OpeningBalanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
  ) {}

  async postOpeningBalance(
    tenant: TenantContext,
    idempotencyKey: string,
    input: PostOpeningBalanceRequest,
  ): Promise<PostInventoryResult> {
    const uniqueIds = Array.from(new Set(input.lines.map((line) => BigInt(line.itemId))));

    const stockedItems = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.item.findMany({
        where: {
          id: { in: uniqueIds },
          fulfillmentMode: "STOCKED",
          isActive: true,
        },
        select: { id: true },
      }),
    );

    const stockedItemIds = new Set<bigint>(stockedItems.map((item) => item.id));
    const postingLines = buildOpeningBalanceLines(input.lines, stockedItemIds);

    return this.inventoryDomain.postMovements(tenant, {
      operation: "OPENING_BALANCE",
      idempotencyKey,
      effectiveAt: new Date(input.effectiveAt),
      lines: postingLines,
    });
  }
}
