import os from "node:os";
import { performance } from "node:perf_hooks";
import { PrismaClient } from "@prisma/client";
import { getPermissionsForRole } from "../src/common/auth/permissions";
import type { TenantContext } from "../src/common/auth/tenant-context.types";
import type { PrismaService } from "../src/database/prisma.service";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import { InventoryDomainService } from "../src/modules/inventory/inventory-domain.service";
import { InventoryQueryService } from "../src/modules/inventory/inventory-query.service";
import { OrganizationsService } from "../src/modules/organizations/organizations.service";
import { OpeningBalanceService } from "../src/modules/purchasing/opening-balance.service";
import { RecipesService } from "../src/modules/recipes/recipes.service";
import { SalesService } from "../src/modules/sales/sales.service";
import { deleteTestOrgStockMovements } from "../test/helpers/cleanup-ledger";

const RECEIPT_COUNT = Number(process.env["BENCHMARK_RECEIPTS"] ?? 100);
const testDatabaseUrl =
  process.env["TEST_DATABASE_URL"] ??
  "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl =
  process.env["MIGRATION_DATABASE_URL"] ??
  "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx]!.toFixed(2));
}

async function runBenchmark(): Promise<void> {
  const appPrisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
  const migratorPrisma = new PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
  const prismaLike = appPrisma as unknown as PrismaService;

  const orgsService = new OrganizationsService(prismaLike);
  const catalogService = new CatalogService(prismaLike);
  const inventoryService = new InventoryDomainService(prismaLike);
  const inventoryQuery = new InventoryQueryService(prismaLike);
  const openingService = new OpeningBalanceService(prismaLike, inventoryService);
  const recipesService = new RecipesService(prismaLike);
  const salesService = new SalesService(prismaLike, inventoryService, recipesService);

  const suffix = Date.now().toString();
  let userId: bigint | null = null;
  let orgId: bigint | null = null;

  try {
    const user = await migratorPrisma.user.create({
      data: { email: `bench-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
    });
    userId = user.id;

    const ws = await orgsService.createOrganization(userId, {
      name: `Benchmark Org ${suffix}`,
      outletName: "Outlet Benchmark",
      timezone: "Asia/Jakarta",
      currency: "IDR",
    });
    orgId = BigInt(ws.organizationId);

    const tenant: TenantContext = {
      userId,
      organizationId: orgId,
      outletId: BigInt(ws.outletId),
      role: "OWNER",
      permissions: getPermissionsForRole("OWNER"),
    };

    const beans = await catalogService.createItem(tenant, {
      sku: "BENCH-BEANS",
      name: "Benchmark Beans",
      itemType: "RAW_MATERIAL",
      fulfillmentMode: "STOCKED",
      baseUnit: "gram",
    });
    const milk = await catalogService.createItem(tenant, {
      sku: "BENCH-MILK",
      name: "Benchmark Milk",
      itemType: "RAW_MATERIAL",
      fulfillmentMode: "STOCKED",
      baseUnit: "ml",
    });
    const latte = await catalogService.createItem(tenant, {
      sku: "BENCH-LATTE",
      name: "Benchmark Latte",
      itemType: "FINISHED_GOOD",
      fulfillmentMode: "MAKE_TO_ORDER",
      baseUnit: "pcs",
      sellingPrice: "25000.00",
    });

    await openingService.postOpeningBalance(tenant, `bench-open-${suffix}`, {
      effectiveAt: "2026-12-09T07:00:00+07:00",
      lines: [
        { itemId: beans.id, quantity: "500000", totalCost: "100000000.00" },
        { itemId: milk.id, quantity: "500000", totalCost: "10000000.00" },
      ],
    });

    const draft = await recipesService.createDraft(tenant, {
      outputItemId: latte.id,
      yieldQty: "1",
      ingredients: [
        { componentItemId: beans.id, netQty: "18", wastePct: "0" },
        { componentItemId: milk.id, netQty: "180", wastePct: "0" },
      ],
    });
    await recipesService.publishRecipe(tenant, BigInt(draft.id), {
      effectiveFrom: "2026-12-09T07:30:00+07:00",
    });

    const latenciesMs: number[] = [];
    const totalStart = performance.now();

    for (let i = 1; i <= RECEIPT_COUNT; i += 1) {
      const t0 = performance.now();
      await salesService.postManualSale(tenant, `bench-sale-${suffix}-${i}`, {
        externalReceiptNo: `BENCH-${i}`,
        sourceSystem: "MANUAL",
        soldAt: "2026-12-09T10:00:00+07:00",
        items: [
          {
            itemId: latte.id,
            isNonStock: false,
            qtySold: "1",
            unitPrice: "25000.00",
            discount: "0.00",
          },
        ],
      });
      latenciesMs.push(performance.now() - t0);
    }

    const totalMs = Number((performance.now() - totalStart).toFixed(2));
    const sorted = [...latenciesMs].sort((a, b) => a - b);
    const recon = await inventoryQuery.reconcileOutletLedger(tenant);

    console.log(
      JSON.stringify(
        {
          environment: {
            node: process.version,
            platform: `${os.platform()} ${os.arch()}`,
            cpus: os.cpus().length,
          },
          receiptCount: RECEIPT_COUNT,
          totalDurationMs: totalMs,
          p50Ms: percentile(sorted, 50),
          p95Ms: percentile(sorted, 95),
          p99Ms: percentile(sorted, 99),
          ledgerConsistent: recon.isConsistent,
        },
        null,
        2,
      ),
    );
  } finally {
    if (orgId !== null) {
      await migratorPrisma.recipeResolutionTrace.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.recipeIngredient.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.recipe.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.outletItemStock.updateMany({
        where: { organizationId: orgId },
        data: { lastMovementId: null },
      });
      await deleteTestOrgStockMovements(migratorPrisma, [orgId]);
      await migratorPrisma.inventoryTransaction.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.outletItemStock.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.item.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.outletMembership.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.organizationMembership.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.outlet.deleteMany({ where: { organizationId: orgId } });
      await migratorPrisma.organization.deleteMany({ where: { id: orgId } });
    }
    if (userId !== null) {
      await migratorPrisma.user.deleteMany({ where: { id: userId } });
    }
    await appPrisma.$disconnect();
    await migratorPrisma.$disconnect();
  }
}

void runBenchmark();
