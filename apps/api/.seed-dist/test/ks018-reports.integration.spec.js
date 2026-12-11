"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const sales_refunds_service_1 = require("../src/modules/corrections/sales-refunds.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const reports_service_1 = require("../src/modules/reports/reports.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-018 Unit 2: Reports (Original vs Adjusted COGS T24, Completeness T32, Cost Simulator T38, Formula-Safe CSV T39 & RBAC T36)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const purchasesService = new purchases_service_1.PurchasesService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const refundsService = new sales_refunds_service_1.SalesRefundsService(prismaLike);
    const reportsService = new reports_service_1.ReportsService(prismaLike);
    let userId;
    let ownerTenant;
    let staffTenant;
    let milkId;
    let beansId;
    let unknownItemId;
    let latteId;
    let latteRecipeId;
    let settlementPostedAt;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks018-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS018 Reports",
            outletName: "Outlet Reports",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        ownerTenant = {
            userId,
            organizationId: BigInt(ws.organizationId),
            outletId: BigInt(ws.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
        };
        staffTenant = {
            userId,
            organizationId: BigInt(ws.organizationId),
            outletId: BigInt(ws.outletId),
            role: "STAFF",
            permissions: (0, permissions_1.getPermissionsForRole)("STAFF"),
        };
        beansId = (await catalogService.createItem(ownerTenant, {
            sku: "KS018-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        // Deliberately include a CSV formula payload in item name to verify T39 neutralization on real DB export!
        milkId = (await catalogService.createItem(ownerTenant, {
            sku: "KS018-MILK",
            name: "=SUM(1+1) Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        unknownItemId = (await catalogService.createItem(ownerTenant, {
            sku: "KS018-UNKNOWN",
            name: "Uncosted Topping",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "pcs",
        })).id;
        latteId = (await catalogService.createItem(ownerTenant, {
            sku: "KS018-LATTE",
            name: "Iced Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "25000.00",
        })).id;
        // Opening: Beans 500g @200/g (100,000), Milk 100ml @20/ml (2,000)
        await openingService.postOpeningBalance(ownerTenant, `ks018-open-${suffix}`, {
            effectiveAt: "2026-12-07T07:00:00+07:00",
            lines: [
                { itemId: beansId, quantity: "500", totalCost: "100000.00" },
                { itemId: milkId, quantity: "100", totalCost: "2000.00" },
            ],
        });
        const draftRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: latteId,
            yieldQty: "1",
            ingredients: [
                { componentItemId: beansId, netQty: "20", wastePct: "0" }, // 4000
                { componentItemId: milkId, netQty: "200", wastePct: "0" }, // 4000 @20 -> baseline HPP = 8000
            ],
        });
        const pubRecipe = await recipesService.publishRecipe(ownerTenant, BigInt(draftRecipe.id), {
            effectiveFrom: "2026-12-07T08:00:00+07:00",
        });
        latteRecipeId = pubRecipe.id;
        // Sale #1 (09:00): 1x Latte @25,000 -> Milk goes 100ml -> -100ml (PROVISIONAL @20 -> originalCogs = 8,000)
        const sale1 = await salesService.postManualSale(ownerTenant, `ks018-sale-1-${suffix}`, {
            externalReceiptNo: "KS018-R1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-07T09:00:00+07:00",
            items: [
                { itemId: latteId, isNonStock: false, qtySold: "1", unitPrice: "25000.00", discount: "0.00" },
            ],
        });
        // Partial refund Rp5,000 on Sale #1 -> effectiveNetRevenue = 20,000
        await refundsService.postRefund(ownerTenant, BigInt(sale1.order.id), {
            amount: "5000.00",
            reason: "Diskon kompensasi",
        });
        // Delayed Purchase (11:00): 500ml Milk @25/ml (12,500) -> settles -100ml deficit -> costAdjustment = +500
        const purDraft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Dairy KS018",
            receivedAt: "2026-12-07T11:00:00+07:00",
            lines: [{ itemId: milkId, quantity: "500", totalCost: "12500.00" }],
        });
        await purchasesService.postReceipt(ownerTenant, BigInt(purDraft.id), `ks018-pur-1-${suffix}`);
        const adj = await migratorPrisma.costAdjustment.findFirstOrThrow({
            where: { organizationId: ownerTenant.organizationId },
        });
        settlementPostedAt = adj.postedAt;
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesRefund.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.recipeResolutionTrace.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.purchaseItem.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.purchase.deleteMany({ where: { organizationId: orgId } });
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
        await migratorPrisma.user.deleteMany({ where: { id: userId } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T24 & FR-REPORT-013/015: separates Original vs Adjusted COGS, respects cutoffAt, and preserves refunds separately", async () => {
        const beforeSettlementCutoff = new Date(settlementPostedAt.getTime() - 60_000).toISOString();
        // 1. Mode ORIGINAL -> selectedCogs = 8000.000000, effectiveNetRevenue = 20000.00, margin = 12000.00
        const orig = await reportsService.getProfitabilityReport(ownerTenant, {
            mode: "ORIGINAL",
        });
        expect(orig.summary.grossNetSales).toBe("25000.00");
        expect(orig.summary.totalRefunds).toBe("5000.00");
        expect(orig.summary.effectiveNetRevenue).toBe("20000.00");
        expect(orig.summary.originalCogs).toBe("8000.000000");
        expect(orig.summary.costAdjustmentsTotal).toBe("500.000000");
        expect(orig.summary.selectedCogs).toBe("8000.000000");
        expect(orig.summary.ingredientMargin).toBe("12000.00");
        // 2. Mode ADJUSTED (latest) -> selectedCogs = 8500.000000, margin = 11500.00
        const adjLatest = await reportsService.getProfitabilityReport(ownerTenant, {
            mode: "ADJUSTED",
        });
        expect(adjLatest.summary.adjustedCogs).toBe("8500.000000");
        expect(adjLatest.summary.selectedCogs).toBe("8500.000000");
        expect(adjLatest.summary.ingredientMargin).toBe("11500.00");
        // 3. Mode ADJUSTED with historical cutoff BEFORE settlement -> excludes +500 adjustment!
        const adjCutoff = await reportsService.getProfitabilityReport(ownerTenant, {
            mode: "ADJUSTED",
            cutoffAt: beforeSettlementCutoff,
        });
        expect(adjCutoff.summary.costAdjustmentsTotal).toBe("0.000000");
        expect(adjCutoff.summary.adjustedCogs).toBe("8000.000000");
        expect(adjCutoff.summary.ingredientMargin).toBe("12000.00");
    });
    it("T38 & T40: Cost Simulator computes what-if overrides with ZERO DB/ledger mutation", async () => {
        const mvBefore = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        // Baseline now uses Beans @200 (4000) + Milk @25 (5000) = HPP 9000, Selling 25000 -> Margin 16000
        // Override Milk to @30 (6000) + Selling Price to 28000 -> Simulated HPP 10000 -> Margin 18000 (+2000)
        const sim = await reportsService.simulateCost(ownerTenant, {
            recipeId: latteRecipeId,
            asOf: "2026-12-07T12:00:00+07:00",
            sellingPriceOverride: "28000.00",
            ingredientCostOverrides: [{ itemId: milkId, unitCost: "30.0000000000" }],
        });
        expect(sim.readOnly).toBe(true);
        expect(sim.baseline.unitCostDisplay).toBe("9000.00");
        expect(sim.simulated.unitCostDisplay).toBe("10000.00");
        expect(sim.unitCostDisplayDelta).toBe("1000.00");
        expect(sim.baseline.margin.ingredientMargin).toBe("16000.00");
        expect(sim.simulated.margin.ingredientMargin).toBe("18000.00");
        expect(sim.ingredientMarginDelta).toBe("2000.00");
        const mvAfter = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        expect(mvAfter).toBe(mvBefore);
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
    it("T32, T36 & T39: handles UNCOSTED completeness, enforces STAFF RBAC redaction, and neutralizes CSV formula injection", async () => {
        // Post an UNCOSTED sale (unknownItemId has zero stock & no cost reference -> Q = -2, UNCOSTED!)
        await salesService.postManualSale(ownerTenant, `ks018-sale-uncosted-${Date.now()}`, {
            externalReceiptNo: "KS018-UNCOSTED",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-07T12:30:00+07:00",
            items: [
                { itemId: unknownItemId, isNonStock: false, qtySold: "2", unitPrice: "5000.00", discount: "0.00" },
            ],
        });
        // T32: Profitability now includes an UNCOSTED order -> final margin MUST be null, knownOriginalCogs preserved
        const profUncosted = await reportsService.getProfitabilityReport(ownerTenant, {
            mode: "ADJUSTED",
        });
        expect(profUncosted.summary.costCompleteness).toBe("INCOMPLETE");
        expect(profUncosted.summary.marginStatus).toBe("UNCOSTED");
        expect(profUncosted.summary.ingredientMargin).toBeNull();
        expect(profUncosted.summary.knownOriginalCogs).toBe("8000.000000");
        expect(profUncosted.summary.knownAdjustedCogs).toBe("8500.000000");
        // Inventory report: OWNER sees separate positive vs negative totals; STAFF gets redacted null!
        const ownerInv = await reportsService.getInventoryReport(ownerTenant);
        expect(ownerInv.totals.positiveItemCount).toBe(2); // Beans + Milk
        expect(ownerInv.totals.negativeItemCount).toBe(1); // Unknown (-2)
        expect(ownerInv.totals.positiveStockValue).toBe("106000.000000"); // Beans 96,000 + Milk 10,000 (400ml @25)
        expect(ownerInv.totals.negativeDeficitValue).toBe("0.000000");
        const staffInv = await reportsService.getInventoryReport(staffTenant);
        expect(staffInv.totals.positiveStockValue).toBeNull();
        expect(staffInv.totals.negativeDeficitValue).toBeNull();
        expect(staffInv.items[0]?.["signedBookValue"]).toBeUndefined();
        // T36: STAFF blocked 403 on profitability, simulator, and profitability CSV export
        await expect(reportsService.getProfitabilityReport(staffTenant, { mode: "ADJUSTED" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        await expect(reportsService.simulateCost(staffTenant, {
            recipeId: latteRecipeId,
            ingredientCostOverrides: [],
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        await expect(reportsService.exportCsvReport(staffTenant, { type: "PROFITABILITY" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        // T39: Inventory CSV export neutralizes `=SUM(1+1) Fresh Milk` -> `'=SUM(1+1) Fresh Milk`
        // and keeps negative decimal `-2.000000` cleanly readable, while STAFF CSV omits cost columns!
        const ownerCsv = await reportsService.exportCsvReport(ownerTenant, { type: "INVENTORY" });
        expect(ownerCsv.csv).toContain("'=SUM(1+1) Fresh Milk");
        expect(ownerCsv.csv).toContain("-2.000000");
        expect(ownerCsv.csv).toContain("signed_book_value");
        const staffCsv = await reportsService.exportCsvReport(staffTenant, { type: "INVENTORY" });
        expect(staffCsv.csv).toContain("'=SUM(1+1) Fresh Milk");
        expect(staffCsv.csv).not.toContain("signed_book_value");
        expect(staffCsv.csv).not.toContain("avg_unit_cost");
    });
});
//# sourceMappingURL=ks018-reports.integration.spec.js.map