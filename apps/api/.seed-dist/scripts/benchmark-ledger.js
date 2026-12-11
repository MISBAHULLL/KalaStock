"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_os_1 = __importDefault(require("node:os"));
const node_perf_hooks_1 = require("node:perf_hooks");
const client_1 = require("@prisma/client");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("../test/helpers/cleanup-ledger");
const RECEIPT_COUNT = Number(process.env["BENCHMARK_RECEIPTS"] ?? 100);
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
function percentile(sorted, p) {
    if (sorted.length === 0)
        return 0;
    const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return Number(sorted[idx].toFixed(2));
}
async function runBenchmark() {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const suffix = Date.now().toString();
    let userId = null;
    let orgId = null;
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
        const tenant = {
            userId,
            organizationId: orgId,
            outletId: BigInt(ws.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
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
        const latenciesMs = [];
        const totalStart = node_perf_hooks_1.performance.now();
        for (let i = 1; i <= RECEIPT_COUNT; i += 1) {
            const t0 = node_perf_hooks_1.performance.now();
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
            latenciesMs.push(node_perf_hooks_1.performance.now() - t0);
        }
        const totalMs = Number((node_perf_hooks_1.performance.now() - totalStart).toFixed(2));
        const sorted = [...latenciesMs].sort((a, b) => a - b);
        const recon = await inventoryQuery.reconcileOutletLedger(tenant);
        console.log(JSON.stringify({
            environment: {
                node: process.version,
                platform: `${node_os_1.default.platform()} ${node_os_1.default.arch()}`,
                cpus: node_os_1.default.cpus().length,
            },
            receiptCount: RECEIPT_COUNT,
            totalDurationMs: totalMs,
            p50Ms: percentile(sorted, 50),
            p95Ms: percentile(sorted, 95),
            p99Ms: percentile(sorted, 99),
            ledgerConsistent: recon.isConsistent,
        }, null, 2));
    }
    finally {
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
            await (0, cleanup_ledger_1.deleteTestOrgStockMovements)(migratorPrisma, [orgId]);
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
//# sourceMappingURL=benchmark-ledger.js.map