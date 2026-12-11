"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-013 Unit 1: Negative Stock Settlement Integration (T12-T16, T40, T43, T44)", () => {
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
    let userId;
    let tenant;
    let milkPartialId; // T12 & T13
    let milkExcessId; // T14 & T44
    let unknownRawId; // T15
    let multiDeficitId; // T16
    let lowerPriceId; // T43
    async function receivePurchase(itemId, qty, totalCost, key) {
        const draft = await purchasesService.createDraft(tenant, {
            supplierName: "PT Settlement Test",
            receivedAt: "2026-12-06T12:00:00+07:00",
            lines: [{ itemId, quantity: qty, totalCost }],
        });
        return purchasesService.postReceipt(tenant, BigInt(draft.id), key);
    }
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks013-s-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS013 Settlement",
            outletName: "Outlet KS013",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        tenant = {
            userId,
            organizationId: BigInt(ws.organizationId),
            outletId: BigInt(ws.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
        };
        milkPartialId = (await catalogService.createItem(tenant, {
            sku: "KS013-T12",
            name: "Milk Partial T12/T13",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        milkExcessId = (await catalogService.createItem(tenant, {
            sku: "KS013-T14",
            name: "Milk Excess T14",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        unknownRawId = (await catalogService.createItem(tenant, {
            sku: "KS013-T15",
            name: "Unknown Cost T15",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        multiDeficitId = (await catalogService.createItem(tenant, {
            sku: "KS013-T16",
            name: "Multi Deficit T16",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        lowerPriceId = (await catalogService.createItem(tenant, {
            sku: "KS013-T43",
            name: "Lower Price T43",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        await openingService.postOpeningBalance(tenant, "ks013-opening", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: milkPartialId, quantity: "500", totalCost: "10000.00" }, // @20
                { itemId: milkExcessId, quantity: "500", totalCost: "10000.00" }, // @20
                { itemId: multiDeficitId, quantity: "1", totalCost: "20.00" }, // @20 (will go negative across 2 sales)
                { itemId: lowerPriceId, quantity: "500", totalCost: "10000.00" }, // @20
            ],
        });
    });
    afterAll(async () => {
        const orgId = tenant.organizationId;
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
    it("T12 & T13: partial receipt 100 @25 -> Q=-50, V=-1000, adj=+500; next 50 @25 -> Q=0, V=0, WMA=null, adj=+250 while anomaly stays OPEN", async () => {
        await salesService.postManualSale(tenant, "t12-sale", {
            externalReceiptNo: "T12-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: milkPartialId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        // T12: Receive 100 @25 = 2500
        await receivePurchase(milkPartialId, "100", "2500.00", "t12-pur-1");
        let balances = await inventoryQuery.listBalances(tenant);
        let bal = balances.items.find((b) => b["itemId"] === milkPartialId);
        expect(bal?.["currentQty"]).toBe("-50.000000");
        expect(bal?.["signedBookValue"]).toBe("-1000.000000");
        expect(bal?.["avgUnitCost"]).toBeNull();
        let adjs = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: tenant.organizationId, itemId: BigInt(milkPartialId) },
            orderBy: { id: "asc" },
        });
        expect(adjs).toHaveLength(1);
        expect(adjs[0]?.amount.toFixed(6)).toBe("500.000000");
        // T13: Receive next 50 @25 = 1250
        await receivePurchase(milkPartialId, "50", "1250.00", "t13-pur-2");
        balances = await inventoryQuery.listBalances(tenant);
        bal = balances.items.find((b) => b["itemId"] === milkPartialId);
        expect(bal?.["currentQty"]).toBe("0.000000");
        expect(bal?.["signedBookValue"]).toBe("0.000000");
        expect(bal?.["avgUnitCost"]).toBeNull();
        adjs = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: tenant.organizationId, itemId: BigInt(milkPartialId) },
            orderBy: { id: "asc" },
        });
        expect(adjs).toHaveLength(2);
        expect(adjs[1]?.amount.toFixed(6)).toBe("250.000000");
        // FR-NEG-012: Deficit is SETTLED, but StockAnomaly investigation remains OPEN until explicitly resolved!
        const deficit = await migratorPrisma.negativeStockDeficit.findFirstOrThrow({
            where: { organizationId: tenant.organizationId, itemId: BigInt(milkPartialId) },
            include: { stockAnomaly: true },
        });
        expect(deficit.status).toBe("SETTLED");
        expect(deficit.remainingQty.toFixed(6)).toBe("0.000000");
        expect(deficit.stockAnomaly.investigationStatus).toBe("OPEN");
    });
    it("T14 & T44: excess receipt 1000 @25 settles -150 @20 -> Q=850, V=21250, WMA=25, adj=+750; subsequent receipt never double-allocates", async () => {
        const sale = await salesService.postManualSale(tenant, "t14-sale", {
            externalReceiptNo: "T14-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: milkExcessId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        await receivePurchase(milkExcessId, "1000", "25000.00", "t14-pur-1");
        const balances = await inventoryQuery.listBalances(tenant);
        const bal = balances.items.find((b) => b["itemId"] === milkExcessId);
        expect(bal?.["currentQty"]).toBe("850.000000");
        expect(bal?.["signedBookValue"]).toBe("21250.000000");
        expect(bal?.["avgUnitCost"]).toBe("25.0000000000");
        const adjs = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: tenant.organizationId, itemId: BigInt(milkExcessId) },
        });
        expect(adjs).toHaveLength(1);
        expect(adjs[0]?.amount.toFixed(6)).toBe("750.000000");
        // Original COGS snapshot on sale remains untouched at 13000.000000 (T24)
        const reloadedSale = await salesService.getSalesOrderById(tenant, BigInt(sale.order.id));
        expect(reloadedSale.originalCogs).toBe("13000.000000");
        // T44: Second receipt does NOT re-settle already settled deficit
        const settlementsBefore = await migratorPrisma.negativeStockSettlement.count({
            where: { organizationId: tenant.organizationId, deficit: { itemId: BigInt(milkExcessId) } },
        });
        await receivePurchase(milkExcessId, "100", "3000.00", "t44-pur-2");
        const settlementsAfter = await migratorPrisma.negativeStockSettlement.count({
            where: { organizationId: tenant.organizationId, deficit: { itemId: BigInt(milkExcessId) } },
        });
        expect(settlementsBefore).toBe(1);
        expect(settlementsAfter).toBe(1);
    });
    it("T15: unknown cost sale 100 settled by 60 @25 then 40 @30 -> final cost adjustments = 2700, Q=0, V=0, original UNCOSTED preserved", async () => {
        const sale = await salesService.postManualSale(tenant, "t15-sale", {
            externalReceiptNo: "T15-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: unknownRawId, isNonStock: false, qtySold: "100", unitPrice: "50.00", discount: "0.00" }],
        });
        expect(sale.order.originalCogs).toBeNull();
        await receivePurchase(unknownRawId, "60", "1500.00", "t15-pur-1");
        await receivePurchase(unknownRawId, "40", "1200.00", "t15-pur-2");
        const balances = await inventoryQuery.listBalances(tenant);
        const bal = balances.items.find((b) => b["itemId"] === unknownRawId);
        expect(bal?.["currentQty"]).toBe("0.000000");
        expect(bal?.["signedBookValue"]).toBe("0.000000");
        const adjs = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: tenant.organizationId, itemId: BigInt(unknownRawId) },
            orderBy: { id: "asc" },
        });
        expect(adjs.map((a) => a.amount.toFixed(6))).toEqual(["1500.000000", "1200.000000"]);
        // Original UNCOSTED snapshot still preserved (originalCogs === null)
        const reloaded = await salesService.getSalesOrderById(tenant, BigInt(sale.order.id));
        expect(reloaded.originalCogs).toBeNull();
        expect(reloaded.costingStatus).toBe("UNCOSTED");
    });
    it("T16 & T43 & T40: oldest-first multi-deficit residual allocation, lower-price negative COGS adjustment, and full ledger reconciliation", async () => {
        // T16: Starting from 1g @20, Sale 1 takes 3g -> deficit #1 = 2g; Sale 2 takes 1g -> deficit #2 = 1g (total deficit = 3g)
        await salesService.postManualSale(tenant, "t16-sale-1", {
            externalReceiptNo: "T16-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: multiDeficitId, isNonStock: false, qtySold: "3", unitPrice: "50.00", discount: "0.00" }],
        });
        await salesService.postManualSale(tenant, "t16-sale-2", {
            externalReceiptNo: "T16-SALE-2",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:05:00+07:00",
            items: [{ itemId: multiDeficitId, isNonStock: false, qtySold: "1", unitPrice: "50.00", discount: "0.00" }],
        });
        // Receive 3g @ total Rp100 (repeating 33.333333...) -> settles deficit #1 (2g) then deficit #2 (1g) with exact residual!
        await receivePurchase(multiDeficitId, "3", "100.00", "t16-pur-1");
        const t16Settlements = await migratorPrisma.negativeStockSettlement.findMany({
            where: { organizationId: tenant.organizationId, deficit: { itemId: BigInt(multiDeficitId) } },
            orderBy: { id: "asc" },
        });
        expect(t16Settlements).toHaveLength(2);
        expect(t16Settlements[0]?.qty.toFixed(6)).toBe("2.000000");
        expect(t16Settlements[1]?.qty.toFixed(6)).toBe("1.000000");
        // Exact sum of allocated receipt values equals Rp100.000000
        const sumAllocated = Number(t16Settlements[0].receiptValue) + Number(t16Settlements[1].receiptValue);
        expect(sumAllocated).toBeCloseTo(100, 6);
        // T43: Lower receipt price (Rp18 vs provisional Rp20) yields NEGATIVE COGS adjustment (-300.000000)
        await salesService.postManualSale(tenant, "t43-sale-1", {
            externalReceiptNo: "T43-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: lowerPriceId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        await receivePurchase(lowerPriceId, "150", "2700.00", "t43-pur-1"); // 150 @18 = 2700 vs provisional 3000 -> -300!
        const t43Adjs = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: tenant.organizationId, itemId: BigInt(lowerPriceId) },
        });
        expect(t43Adjs).toHaveLength(1);
        expect(t43Adjs[0]?.amount.toFixed(6)).toBe("-300.000000");
        // T40: Full outlet ledger reconciliation across ALL settled & unsettled items must be 100% consistent!
        const recon = await inventoryQuery.reconcileOutletLedger(tenant);
        expect(recon.isConsistent).toBe(true);
        expect(recon.discrepancies).toHaveLength(0);
    });
});
//# sourceMappingURL=ks013-settlement.integration.spec.js.map