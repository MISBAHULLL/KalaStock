import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { ERROR_CODES, type PostManualSaleRequest, type SalesOrderLineInput } from "@kalastock/contracts";
import {
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantizeDecimal,
  type BomLeafRequirement,
  type BomResolutionTraceEntry,
  type CostStatus,
} from "@kalastock/domain";
import { redactCostFields } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  InventoryDomainService,
  type InventoryPostingLine,
  type PostedMovementSummary,
} from "../inventory/inventory-domain.service";
import { RecipesService } from "../recipes/recipes.service";
import {
  buildCanonicalReceiptKey,
  computeReceiptFingerprint,
  computeSalesOrderItemOriginalCogs,
  computeSalesOrderTotalsAndCostingStatus,
  type ConsumptionCostSnapshot,
} from "./sales.helpers";

export interface SalesConsumptionView {
  readonly id: string;
  readonly itemId: string;
  readonly qty: string;
  readonly coveredQty: string;
  readonly knownCost?: string;
  readonly originalCost?: string | null;
  readonly costStatus: string;
}

export interface SalesOrderItemView {
  readonly id: string;
  readonly itemId: string | null;
  readonly isNonStock: boolean;
  readonly qtySold: string;
  readonly unitPrice: string;
  readonly discount: string;
  readonly recipeId: string | null;
  readonly originalCogs?: string | null;
  readonly consumptions: readonly SalesConsumptionView[];
}

export interface SalesOrderView {
  readonly id: string;
  readonly sourceSystem: string;
  readonly externalReceiptNo: string;
  readonly canonicalReceiptKey: string;
  readonly fingerprint: string;
  readonly soldAt: string;
  readonly postedAt: string | null;
  readonly status: string;
  readonly costingStatus: string;
  readonly grossRevenue: string;
  readonly discount: string;
  readonly netRevenue: string;
  readonly originalCogs?: string | null;
  readonly knownCogs?: string;
  readonly inventoryTransactionId: string | null;
  readonly items: readonly SalesOrderItemView[];
}

export interface PostManualSaleResult {
  readonly idempotentReplay: boolean;
  readonly order: SalesOrderView;
}

interface ResolvedSaleLinePlan {
  readonly lineIndex: number;
  readonly line: SalesOrderLineInput;
  readonly itemId: bigint | null;
  readonly recipeId: bigint | null;
  readonly trace: readonly BomResolutionTraceEntry[];
  readonly leaves: readonly BomLeafRequirement[];
}

interface FlatConsumptionPlan {
  readonly lineIndex: number;
  readonly leafItemId: bigint;
  readonly qty: string;
}

function isPrismaUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002";
}

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryDomain: InventoryDomainService,
    private readonly recipesService: RecipesService,
  ) {}

  /**
   * Posts a manual (or normalized POS) sale atomically (T08, T11, T15, T19, T21, T23, T24, T45):
   * - Validates duplicate canonical receipt key vs fingerprint (T17)
   * - Resolves event-time recipes at `soldAt` (T23) and stops at STOCKED boundaries (T08)
   * - Executes atomic `SALE_OUT` movements via InventoryDomainService (negative stock allowed for valid sales only!)
   * - Persists `sales_orders`, `sales_order_items`, `sales_item_consumptions`, `recipe_resolution_traces`,
   *   and whenever deficit > 0: `stock_anomalies` + `negative_stock_deficits` in the EXACT SAME transaction!
   */
  async postManualSale(
    tenant: TenantContext,
    idempotencyKey: string,
    input: PostManualSaleRequest,
    options?: {
      readonly afterPersistHook?: (tx: Prisma.TransactionClient) => Promise<void>;
    },
  ): Promise<PostManualSaleResult> {
    if (!idempotencyKey || idempotencyKey.trim().length === 0) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
    }

    const canonicalReceiptKey = buildCanonicalReceiptKey(input.externalReceiptNo);
    const soldAt = new Date(input.soldAt);
    const fingerprint = computeReceiptFingerprint({
      outletId: tenant.outletId,
      sourceSystem: input.sourceSystem,
      canonicalReceiptKey,
      soldAt,
      items: input.items,
    });

    // Validate line-level revenue & discounts upfront before acquiring DB locks
    const baseRevenue = computeSalesOrderTotalsAndCostingStatus(input.items, []);

    // 1. Check canonical receipt uniqueness / conflict before posting (T17)
    const existingByReceipt = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.salesOrder.findUnique({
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
      }),
    );

    if (existingByReceipt) {
      if (existingByReceipt.fingerprint !== fingerprint) {
        throw new DomainException(
          ERROR_CODES.RECEIPT_CONFLICT,
          `Struk ${canonicalReceiptKey} sudah pernah diposting dengan isi yang berbeda.`,
          { canonicalReceiptKey },
        );
      }
      return {
        idempotentReplay: true,
        order: this.toView(existingByReceipt, tenant),
      };
    }

    // 2. Load active catalog items referenced by stock lines
    const referencedItemIds = Array.from(
      new Set(
        input.items
          .filter((l) => !l.isNonStock && Boolean(l.itemId))
          .map((l) => BigInt(l.itemId!)),
      ),
    );

    const catalogItems = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      referencedItemIds.length === 0
        ? Promise.resolve([])
        : tx.item.findMany({
            where: { id: { in: referencedItemIds }, isActive: true },
            select: { id: true, fulfillmentMode: true },
          }),
    );

    const catalogById = new Map(catalogItems.map((i) => [i.id, i]));
    if (catalogById.size !== referencedItemIds.length) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Semua item penjualan stok harus valid dan berstatus aktif.",
      );
    }

    // 3. Resolve event-time BOM at `soldAt` for every line (T08, T23, T45)
    const linePlans: ResolvedSaleLinePlan[] = [];
    const flatConsumptions: FlatConsumptionPlan[] = [];

    for (let idx = 0; idx < input.items.length; idx += 1) {
      const line = input.items[idx]!;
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

      const itemId = BigInt(line.itemId!);
      const meta = catalogById.get(itemId)!;

      if (meta.fulfillmentMode === "STOCKED") {
        const qtyStr = quantizeDecimal(parseStrictDecimal(line.qtySold, "qtySold"), QUANTITY_SCALE);
        const leaves: BomLeafRequirement[] = [{ itemId: itemId.toString(), qty: qtyStr }];
        linePlans.push({
          lineIndex: idx,
          line,
          itemId,
          recipeId: null,
          trace: [],
          leaves,
        });
        flatConsumptions.push({ lineIndex: idx, leafItemId: itemId, qty: qtyStr });
      } else {
        const resolution = await this.recipesService.resolveConsumptionAtEventTime(
          tenant,
          itemId,
          line.qtySold,
          soldAt,
        );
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
        const createdOrder = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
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
      } catch (err) {
        if (isPrismaUniqueViolation(err)) {
          const raced = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
            tx.salesOrder.findUnique({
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
            }),
          );
          if (raced && raced.fingerprint === fingerprint) {
            return { idempotentReplay: true, order: this.toView(raced, tenant) };
          }
          throw new DomainException(
            ERROR_CODES.RECEIPT_CONFLICT,
            `Struk ${canonicalReceiptKey} sudah pernah diposting dengan isi yang berbeda.`,
          );
        }
        throw err;
      }
    }

    // 4B. Stock-consuming receipt: post atomically through InventoryDomainService (T11, T15, T19, T21)
    const postingLines: InventoryPostingLine[] = flatConsumptions.map((c) => ({
      itemId: c.leafItemId,
      direction: "SALE_OUT",
      movementType: "SALE_OUT",
      qty: c.qty,
    }));

    let createdOrderId: bigint | null = null;

    const posting = await this.inventoryDomain.postMovements(tenant, {
      operation: "SALE_POST",
      idempotencyKey: idempotencyKey.trim(),
      effectiveAt: soldAt,
      lines: postingLines,
      beforeCommitHook: async (tx, inventoryTransactionId, postedMovements) => {
        if (postedMovements.length !== flatConsumptions.length) {
          throw new DomainException(
            ERROR_CODES.INTERNAL_ERROR,
            "Jumlah movement SALE_OUT tidak cocok dengan rencana konsumsi penjualan.",
          );
        }

        // Group posted movement allocations back to each sales order line
        const movementsByLine = new Map<
          number,
          Array<{ readonly plan: FlatConsumptionPlan; readonly mv: PostedMovementSummary }>
        >();
        const allConsumptionSnapshots: ConsumptionCostSnapshot[] = [];

        for (let i = 0; i < flatConsumptions.length; i += 1) {
          const plan = flatConsumptions[i]!;
          const mv = postedMovements[i]!;
          const alloc = mv.saleAllocation;
          if (!alloc) {
            throw new DomainException(
              ERROR_CODES.INTERNAL_ERROR,
              "Metadata alokasi biaya SALE_OUT tidak tersedia.",
            );
          }

          allConsumptionSnapshots.push({
            knownCost: alloc.knownCogs,
            originalCost: alloc.originalCogs,
            costStatus: alloc.costStatus as CostStatus,
          });

          const list = movementsByLine.get(plan.lineIndex) ?? [];
          list.push({ plan, mv });
          movementsByLine.set(plan.lineIndex, list);
        }

        const orderRollup = computeSalesOrderTotalsAndCostingStatus(
          input.items,
          allConsumptionSnapshots,
        );

        let orderHeader: { id: bigint };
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
        } catch (err) {
          if (isPrismaUniqueViolation(err)) {
            throw new DomainException(
              ERROR_CODES.RECEIPT_CONFLICT,
              `Struk ${canonicalReceiptKey} sudah pernah diposting sebelumnya.`,
              { canonicalReceiptKey },
            );
          }
          throw err;
        }

        createdOrderId = orderHeader.id;

        for (const plan of linePlans) {
          const lineMovements = movementsByLine.get(plan.lineIndex) ?? [];
          const lineSnapshots: ConsumptionCostSnapshot[] = lineMovements.map(({ mv }) => ({
            knownCost: mv.saleAllocation!.knownCogs,
            originalCost: mv.saleAllocation!.originalCogs,
            costStatus: mv.saleAllocation!.costStatus as CostStatus,
          }));

          const lineOriginalCogs = computeSalesOrderItemOriginalCogs(lineSnapshots);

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
                trace: [...plan.trace] as unknown as Prisma.InputJsonValue,
              },
            });
          }

          for (const { plan: leafPlan, mv } of lineMovements) {
            const alloc = mv.saleAllocation!;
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

    const persisted = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      createdOrderId !== null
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
          }),
    );

    return {
      idempotentReplay: posting.idempotentReplay,
      order: this.toView(persisted, tenant),
    };
  }

  async listSalesOrders(tenant: TenantContext): Promise<readonly SalesOrderView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.salesOrder.findMany({
        where: { outletId: tenant.outletId },
        orderBy: [{ soldAt: "desc" }, { id: "desc" }],
        include: {
          items: {
            orderBy: { id: "asc" },
            include: { consumptions: { orderBy: { id: "asc" } } },
          },
        },
      }),
    );
    return rows.map((row) => this.toView(row, tenant));
  }

  async getSalesOrderById(tenant: TenantContext, orderId: bigint): Promise<SalesOrderView> {
    const row = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.salesOrder.findUnique({
        where: { id: orderId },
        include: {
          items: {
            orderBy: { id: "asc" },
            include: { consumptions: { orderBy: { id: "asc" } } },
          },
        },
      }),
    );
    if (!row || row.outletId !== tenant.outletId) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Transaksi penjualan tidak ditemukan.");
    }
    return this.toView(row, tenant);
  }

  private toView(
    order: {
      id: bigint;
      sourceSystem: string;
      externalReceiptNo: string;
      canonicalReceiptKey: string;
      fingerprint: string;
      soldAt: Date;
      postedAt: Date | null;
      status: string;
      costingStatus: string;
      grossRevenue: { toFixed(dp: number): string };
      discount: { toFixed(dp: number): string };
      netRevenue: { toFixed(dp: number): string };
      originalCogs: { toFixed(dp: number): string } | null;
      knownCogs: { toFixed(dp: number): string };
      inventoryTransactionId: bigint | null;
      items: {
        id: bigint;
        itemId: bigint | null;
        isNonStock: boolean;
        qtySold: { toFixed(dp: number): string };
        unitPrice: { toFixed(dp: number): string };
        discount: { toFixed(dp: number): string };
        recipeId: bigint | null;
        originalCogs: { toFixed(dp: number): string } | null;
        consumptions: {
          id: bigint;
          itemId: bigint;
          qty: { toFixed(dp: number): string };
          coveredQty: { toFixed(dp: number): string };
          knownCost: { toFixed(dp: number): string };
          originalCost: { toFixed(dp: number): string } | null;
          costStatus: string;
        }[];
      }[];
    },
    tenant: TenantContext,
  ): SalesOrderView {
    const raw: SalesOrderView = {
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
      items: order.items.map((item) =>
        redactCostFields(
          {
            id: item.id.toString(),
            itemId: item.itemId ? item.itemId.toString() : null,
            isNonStock: item.isNonStock,
            qtySold: item.qtySold.toFixed(6),
            unitPrice: item.unitPrice.toFixed(2),
            discount: item.discount.toFixed(2),
            recipeId: item.recipeId ? item.recipeId.toString() : null,
            originalCogs: item.originalCogs ? item.originalCogs.toFixed(6) : null,
            consumptions: item.consumptions.map((c) =>
              redactCostFields(
                {
                  id: c.id.toString(),
                  itemId: c.itemId.toString(),
                  qty: c.qty.toFixed(6),
                  coveredQty: c.coveredQty.toFixed(6),
                  knownCost: c.knownCost.toFixed(6),
                  originalCost: c.originalCost ? c.originalCost.toFixed(6) : null,
                  costStatus: c.costStatus,
                },
                tenant.permissions,
                ["knownCost", "originalCost"],
              ) as unknown as SalesConsumptionView,
            ),
          },
          tenant.permissions,
          ["originalCogs"],
        ) as unknown as SalesOrderItemView,
      ),
    };

    return redactCostFields(
      raw as unknown as Record<string, unknown>,
      tenant.permissions,
      ["originalCogs", "knownCogs"],
    ) as unknown as SalesOrderView;
  }
}
