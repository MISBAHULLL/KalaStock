"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-012 Unit 2: Manual Sales Posting, Negative Stock Deficits, Event-Time Snapshots, Rollback & Non-Stock (T08, T11, T15, T19, T21, T23, T24, T36, T40, T45)", () => {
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
    let userId;
    let ownerTenant;
    let staffTenant;
    let milkId;
    let unknownRawId;
    let beansId;
    let sugarId;
    let syrupId;
    let espressoId;
    let latteId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks012-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS012",
            outletName: "Outlet KS012",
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
        milkId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        unknownRawId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-MATCHA",
            name: "Uncosted Matcha",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        beansId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        sugarId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-SUGAR",
            name: "Sugar",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        syrupId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-SYRUP",
            name: "Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        espressoId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-ESPRESSO",
            name: "Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        latteId = (await catalogService.createItem(ownerTenant, {
            sku: "KS012-LATTE",
            name: "Vanilla Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        // Seed opening balances:
        // - Milk: 500 ml @ Rp20/ml = Rp10,000 (exact T11 fixture!)
        // - Beans: 1000 g @ Rp200/g = Rp200,000
        // - Sugar: 1000 g @ Rp10/g = Rp10,000
        // - Syrup: 500 ml @ Rp25/ml = Rp12,500
        // (unknownRawId intentionally has 0 balance and NO cost reference for T15!)
        await openingService.postOpeningBalance(ownerTenant, "ks012-opening-1", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: milkId, quantity: "500", totalCost: "10000.00" },
                { itemId: beansId, quantity: "1000", totalCost: "200000.00" },
                { itemId: sugarId, quantity: "1000", totalCost: "10000.00" },
                { itemId: syrupId, quantity: "500", totalCost: "12500.00" },
            ],
        });
        // Publish recipes for T08 & T23:
        const syrupV1 = await recipesService.createDraft(ownerTenant, {
            outputItemId: syrupId,
            yieldQty: "1000",
            ingredients: [{ componentItemId: sugarId, netQty: "500", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(syrupV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        const espressoV1 = await recipesService.createDraft(ownerTenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espressoV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        const latteV1 = await recipesService.createDraft(ownerTenant, {
            outputItemId: latteId,
            yieldQty: "1",
            ingredients: [
                { componentItemId: syrupId, netQty: "20", wastePct: "0" },
                { componentItemId: espressoId, netQty: "1", wastePct: "0" },
            ],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(latteV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        // Espresso v2 (20g beans) effective 12:00
        const espressoV2 = await recipesService.createDraft(ownerTenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "20", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espressoV2.id), {
            effectiveFrom: "2026-12-06T12:00:00+07:00",
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.recipeResolutionTrace.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.recipeIngredient.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.recipe.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.itemCostReference.deleteMany({ where: { organizationId: orgId } });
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
    it("T11, T24, T36 & T40: 500 ml @20 sale 650 ml -> Q=-150, V=-3000, COGS=13000 PROVISIONAL, creates anomaly+deficit, preserves original COGS after price change & redacts STAFF", async () => {
        const posted = await salesService.postManualSale(ownerTenant, "ks012-sale-t11", {
            externalReceiptNo: "MAN-T11-001",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [
                {
                    itemId: milkId,
                    isNonStock: false,
                    qtySold: "650",
                    unitPrice: "50.00",
                    discount: "0.00",
                },
            ],
        });
        expect(posted.idempotentReplay).toBe(false);
        expect(posted.order.status).toBe("POSTED");
        expect(posted.order.costingStatus).toBe("PROVISIONAL");
        expect(posted.order.knownCogs).toBe("13000.000000");
        expect(posted.order.originalCogs).toBe("13000.000000");
        expect(posted.order.items[0]?.originalCogs).toBe("13000.000000");
        expect(posted.order.items[0]?.consumptions[0]).toMatchObject({
            itemId: milkId,
            qty: "650.000000",
            coveredQty: "500.000000",
            knownCost: "13000.000000",
            originalCost: "13000.000000",
            costStatus: "PROVISIONAL",
        });
        // Balance projection: Q = -150, V = -3000, WMA = null, lastKnownCost = 20
        const balances = await inventoryQuery.listBalances(ownerTenant);
        const milkBal = balances.items.find((b) => b["itemId"] === milkId);
        expect(milkBal?.["currentQty"]).toBe("-150.000000");
        expect(milkBal?.["signedBookValue"]).toBe("-3000.000000");
        expect(milkBal?.["avgUnitCost"]).toBeNull();
        expect(milkBal?.["lastKnownCost"]).toBe("20.0000000000");
        // Verify OPEN stock_anomaly & negative_stock_deficit were created atomically
        const deficits = await migratorPrisma.negativeStockDeficit.findMany({
            where: { organizationId: ownerTenant.organizationId, itemId: BigInt(milkId) },
            include: { stockAnomaly: true },
        });
        expect(deficits).toHaveLength(1);
        expect(deficits[0]?.originalQty.toFixed(6)).toBe("150.000000");
        expect(deficits[0]?.remainingQty.toFixed(6)).toBe("150.000000");
        expect(deficits[0]?.provisionalUnitCost?.toFixed(10)).toBe("20.0000000000");
        expect(deficits[0]?.remainingProvisionalValue.toFixed(6)).toBe("3000.000000");
        expect(deficits[0]?.stockAnomaly.investigationStatus).toBe("OPEN");
        // T24: Later price reference change does NOT rewrite original COGS snapshot
        await catalogService.setCostReference(ownerTenant, BigInt(milkId), {
            unitCost: "35",
            reason: "Kenaikan harga susu supplier",
            effectiveAt: "2026-12-06T09:30:00+07:00",
        });
        const reloaded = await salesService.getSalesOrderById(ownerTenant, BigInt(posted.order.id));
        expect(reloaded.originalCogs).toBe("13000.000000");
        // T36: STAFF view omits all COGS fields
        const staffOrder = await salesService.getSalesOrderById(staffTenant, BigInt(posted.order.id));
        expect(staffOrder.originalCogs).toBeUndefined();
        expect(staffOrder.knownCogs).toBeUndefined();
        expect(staffOrder.items[0]?.originalCogs).toBeUndefined();
        expect(staffOrder.items[0]?.consumptions[0]?.originalCost).toBeUndefined();
        // T40: Ledger sums match balance projections
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
    it("T15: unknown-cost sale creates UNCOSTED snapshot (originalCogs = null) and open deficit with null provisionalUnitCost", async () => {
        const res = await salesService.postManualSale(ownerTenant, "ks012-sale-t15", {
            externalReceiptNo: "MAN-T15-001",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:45:00+07:00",
            items: [
                {
                    itemId: unknownRawId,
                    isNonStock: false,
                    qtySold: "100",
                    unitPrice: "500.00",
                    discount: "0.00",
                },
            ],
        });
        expect(res.order.costingStatus).toBe("UNCOSTED");
        expect(res.order.originalCogs).toBeNull();
        expect(res.order.knownCogs).toBe("0.000000");
        expect(res.order.items[0]?.originalCogs).toBeNull();
        const deficits = await migratorPrisma.negativeStockDeficit.findMany({
            where: { organizationId: ownerTenant.organizationId, itemId: BigInt(unknownRawId) },
        });
        expect(deficits).toHaveLength(1);
        expect(deficits[0]?.originalQty.toFixed(6)).toBe("100.000000");
        expect(deficits[0]?.provisionalUnitCost).toBeNull();
        expect(deficits[0]?.remainingProvisionalValue.toFixed(6)).toBe("0.000000");
    });
    it("T08, T23 & T45: historical 10:00 Latte resolves v1 (18g) + stops at STOCKED Syrup + non-stock delivery fee; 12:00 Latte resolves v2 (20g)", async () => {
        const sale10 = await salesService.postManualSale(ownerTenant, "ks012-sale-t23-10", {
            externalReceiptNo: "MAN-T23-1000",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T10:00:00+07:00",
            items: [
                { itemId: latteId, isNonStock: false, qtySold: "2", unitPrice: "25000.00", discount: "0.00" },
                { isNonStock: true, qtySold: "1", unitPrice: "5000.00", discount: "0.00" }, // T45 delivery fee
            ],
        });
        expect(sale10.order.netRevenue).toBe("55000.00");
        expect(sale10.order.costingStatus).toBe("FINAL");
        // 2 * (18g beans * 200 + 20ml syrup * 25) = 2 * (3600 + 500) = 8200
        expect(sale10.order.originalCogs).toBe("8200.000000");
        // T45: Non-stock line has 0 consumptions and 0.000000 COGS
        expect(sale10.order.items[1]?.isNonStock).toBe(true);
        expect(sale10.order.items[1]?.consumptions).toHaveLength(0);
        expect(sale10.order.items[1]?.originalCogs).toBe("0.000000");
        // Verify recipe_resolution_traces persisted
        const traces = await migratorPrisma.recipeResolutionTrace.findMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        expect(traces.length).toBeGreaterThanOrEqual(1);
        // T23 at 12:00: Espresso v2 (20g beans) -> 1 * (20g * 200 + 20ml * 25) = 4500
        const sale12 = await salesService.postManualSale(ownerTenant, "ks012-sale-t23-12", {
            externalReceiptNo: "MAN-T23-1200",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T12:00:00+07:00",
            items: [
                { itemId: latteId, isNonStock: false, qtySold: "1", unitPrice: "25000.00", discount: "0.00" },
            ],
        });
        expect(sale12.order.originalCogs).toBe("4500.000000");
        // T08: Sugar balance was NEVER touched (remained 1000g)
        const balances = await inventoryQuery.listBalances(ownerTenant);
        expect(balances.items.find((b) => b["itemId"] === sugarId)?.["currentQty"]).toBe("1000.000000");
        // Beans consumed: 36g (at 10:00) + 20g (at 12:00) = 56g -> 944g remaining
        expect(balances.items.find((b) => b["itemId"] === beansId)?.["currentQty"]).toBe("944.000000");
    });
    it("T19 & T21: mid-post crash rolls back order+movements atomically; idempotent replay returns same order; changed receipt content returns 409 RECEIPT_CONFLICT", async () => {
        const beansBefore = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId)?.["currentQty"];
        // T19: Inject crash right after persisting order inside the transaction
        await expect(salesService.postManualSale(ownerTenant, "ks012-sale-t19-crash", {
            externalReceiptNo: "MAN-T19-CRASH",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T12:30:00+07:00",
            items: [
                { itemId: beansId, isNonStock: false, qtySold: "10", unitPrice: "500.00", discount: "0.00" },
            ],
        }, {
            afterPersistHook: async () => {
                throw new Error("Simulated mid-sale crash (T19)");
            },
        })).rejects.toThrow("Simulated mid-sale crash (T19)");
        // Order must NOT exist and Beans balance must be completely unchanged
        const crashedOrder = await migratorPrisma.salesOrder.findFirst({
            where: { organizationId: ownerTenant.organizationId, canonicalReceiptKey: "MAN-T19-CRASH" },
        });
        expect(crashedOrder).toBeNull();
        const beansAfter = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId)?.["currentQty"];
        expect(beansAfter).toBe(beansBefore);
        // T21: Idempotent replay with same receipt content
        const replay = await salesService.postManualSale(ownerTenant, "ks012-sale-t23-12", {
            externalReceiptNo: "man-t23-1200",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T12:00:00+07:00",
            items: [
                { itemId: latteId, isNonStock: false, qtySold: "1", unitPrice: "25000.00", discount: "0.00" },
            ],
        });
        expect(replay.idempotentReplay).toBe(true);
        // T17/T21: Same receipt number with DIFFERENT content -> 409 RECEIPT_CONFLICT
        await expect(salesService.postManualSale(ownerTenant, "ks012-sale-t23-12-diff", {
            externalReceiptNo: "MAN-T23-1200",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T12:00:00+07:00",
            items: [
                { itemId: latteId, isNonStock: false, qtySold: "5", unitPrice: "25000.00", discount: "0.00" },
            ],
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.RECEIPT_CONFLICT, statusCode: 409 });
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
});
//# sourceMappingURL=ks012-sales.integration.spec.js.map