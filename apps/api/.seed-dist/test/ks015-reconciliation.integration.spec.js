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
const stock_counts_service_1 = require("../src/modules/reconciliation/stock-counts.service");
const waste_service_1 = require("../src/modules/reconciliation/waste.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-015 Unit 2: Waste Records & Stock Opname Baseline, Stale Conflict, Zero Count & Positive Settlement (T26, T27, T36, T40, FR-COUNT-011)", () => {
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
    const wasteService = new waste_service_1.WasteService(prismaLike, inventoryService, recipesService);
    const stockCountsService = new stock_counts_service_1.StockCountsService(prismaLike, inventoryService);
    let userId;
    let ownerTenant;
    let staffTenant;
    let beansId;
    let espressoId;
    let milkId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks015-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS015 Opname",
            outletName: "Outlet Opname",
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
            sku: "KS015-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        espressoId = (await catalogService.createItem(ownerTenant, {
            sku: "KS015-ESPRESSO",
            name: "Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        milkId = (await catalogService.createItem(ownerTenant, {
            sku: "KS015-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        await openingService.postOpeningBalance(ownerTenant, "ks015-open", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: beansId, quantity: "500", totalCost: "100000.00" }, // @200/g
                { itemId: milkId, quantity: "500", totalCost: "10000.00" }, // @20/ml
            ],
        });
        const espRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espRecipe.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockCountItem.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockCount.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.wasteRecord.deleteMany({ where: { organizationId: orgId } });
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
        await migratorPrisma.user.deleteMany({ where: { id: userId } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T26: waste then opname does not repeat deduction; separates INTERNAL_USE_OUT, expands MTO waste, and rejects negative-stock waste", async () => {
        // 1. Waste 50g Beans (SPILL -> WASTE_OUT) -> 450g
        const spill = await wasteService.postWasteRecord(ownerTenant, "ks015-waste-1", {
            itemId: beansId,
            qty: "50",
            reason: "SPILL",
            notes: "Tumpah saat grinder calibration",
            effectiveAt: "2026-12-06T09:00:00+07:00",
        });
        expect(spill.posting.movements[0]?.movementType).toBe("WASTE_OUT");
        // 2. Opname right after waste captures baseline 450g -> physical 450g -> 0 variance, NO duplicate deduction!
        const session = await stockCountsService.createSession(ownerTenant, { itemIds: [beansId] });
        expect(session.items[0]?.baselineQty).toBe("450.000000");
        await stockCountsService.submitCounts(ownerTenant, BigInt(session.id), {
            items: [{ itemId: beansId, physicalQty: "450", reason: "Sesuai pasca waste" }],
        });
        const approved = await stockCountsService.approveAndPost(ownerTenant, BigInt(session.id), "ks015-opname-zero", { effectiveAt: "2026-12-06T09:30:00+07:00", reason: "Verifikasi stok pasca waste" });
        expect(approved.posting).toBeNull();
        expect(approved.previews[0]?.adjustmentDirection).toBe("NONE");
        // 3. Internal Use 10g -> INTERNAL_USE_OUT (FR-WASTE-009) -> 440g
        const internalUse = await wasteService.postWasteRecord(ownerTenant, "ks015-internal-1", {
            itemId: beansId,
            qty: "10",
            reason: "INTERNAL_USE",
            effectiveAt: "2026-12-06T10:00:00+07:00",
        });
        expect(internalUse.posting.movements[0]?.movementType).toBe("INTERNAL_USE_OUT");
        // 4. Make-to-order waste (1 Espresso Shot -> expands 18g Beans WASTE_OUT, FR-WASTE-006) -> 422g
        const mtoWaste = await wasteService.postWasteRecord(ownerTenant, "ks015-mto-waste", {
            itemId: espressoId,
            qty: "1",
            reason: "PREPARATION_ERROR",
            effectiveAt: "2026-12-06T10:15:00+07:00",
        });
        expect(mtoWaste.posting.movements[0]?.itemId).toBe(beansId);
        expect(mtoWaste.posting.movements[0]?.qtyDelta).toBe("-18.000000");
        // 5. Waste exceeding stock is strictly rejected (FR-WASTE-005: never negative stock)
        await expect(wasteService.postWasteRecord(ownerTenant, "ks015-waste-overflow", {
            itemId: beansId,
            qty: "9999",
            reason: "SPOILED",
            effectiveAt: "2026-12-06T10:30:00+07:00",
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.INSUFFICIENT_STOCK, statusCode: 422 });
        const bal = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId);
        expect(bal?.["currentQty"]).toBe("422.000000");
    });
    it("T27 & T36: stale baseline rejects 409 STOCK_COUNT_CONFLICT, STAFF cannot approve (403), recount with physical 0 empties shelf cleanly", async () => {
        const staleSession = await stockCountsService.createSession(ownerTenant, { itemIds: [beansId] });
        await stockCountsService.submitCounts(ownerTenant, BigInt(staleSession.id), {
            items: [{ itemId: beansId, physicalQty: "0", reason: "Rak kosong" }],
        });
        // Concurrent movement mutates Beans version (422g -> 420g)
        await wasteService.postWasteRecord(ownerTenant, "ks015-stale-trigger", {
            itemId: beansId,
            qty: "2",
            reason: "SPILL",
            effectiveAt: "2026-12-06T11:00:00+07:00",
        });
        // T36: STAFF cannot approve opname
        await expect(stockCountsService.approveAndPost(staffTenant, BigInt(staleSession.id), "ks015-staff-approve", { effectiveAt: "2026-12-06T11:05:00+07:00", reason: "Coba approve staff" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        // T27: Stale version rejects 409 STOCK_COUNT_CONFLICT
        await expect(stockCountsService.approveAndPost(ownerTenant, BigInt(staleSession.id), "ks015-stale-approve", { effectiveAt: "2026-12-06T11:05:00+07:00", reason: "Approve stale baseline" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.STOCK_COUNT_CONFLICT, statusCode: 409 });
        // T27 Recount: fresh session captures baseline 420g -> physical "0" is valid -> Q=0, V=0, WMA=null!
        const freshSession = await stockCountsService.createSession(ownerTenant, { itemIds: [beansId] });
        expect(freshSession.items[0]?.baselineQty).toBe("420.000000");
        await stockCountsService.submitCounts(ownerTenant, BigInt(freshSession.id), {
            items: [{ itemId: beansId, physicalQty: "0", reason: "Recount dikonfirmasi rak kosong" }],
        });
        const approved = await stockCountsService.approveAndPost(ownerTenant, BigInt(freshSession.id), "ks015-fresh-zero", { effectiveAt: "2026-12-06T11:10:00+07:00", reason: "Approve recount rak kosong" });
        expect(approved.session.status).toBe("POSTED");
        expect(approved.posting?.movements[0]?.movementType).toBe("COUNT_ADJUSTMENT_OUT");
        const bal = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId);
        expect(bal?.["currentQty"]).toBe("0.000000");
        expect(bal?.["signedBookValue"]).toBe("0.000000");
        expect(bal?.["avgUnitCost"]).toBeNull();
    });
    it("FR-COUNT-011 & T40: positive opname adjustment automatically settles open negative stock deficit and keeps ledger consistent", async () => {
        // Milk starts 500 ml @20 -> sell 650 ml -> Q=-150, V=-3000 (OPEN deficit)
        await salesService.postManualSale(ownerTenant, "ks015-milk-neg", {
            externalReceiptNo: "OPNAME-NEG-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T12:00:00+07:00",
            items: [{ itemId: milkId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        const milkSession = await stockCountsService.createSession(ownerTenant, { itemIds: [milkId] });
        expect(milkSession.items[0]?.baselineQty).toBe("-150.000000");
        // Physical count finds 50 ml -> variance = +200 ml @ approvedUnitCost Rp25/ml
        await stockCountsService.submitCounts(ownerTenant, BigInt(milkSession.id), {
            items: [
                {
                    itemId: milkId,
                    physicalQty: "50",
                    reason: "Stok fisik ditemukan di chiller belakang",
                    approvedUnitCost: "25",
                },
            ],
        });
        await stockCountsService.approveAndPost(ownerTenant, BigInt(milkSession.id), "ks015-milk-pos-settle", { effectiveAt: "2026-12-06T12:30:00+07:00", reason: "Adjustment positif opname susu" });
        // 150 ml settled deficit @25 (adj = +750), remaining 50 ml positive @25 = Rp1,250
        const milkBal = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === milkId);
        expect(milkBal?.["currentQty"]).toBe("50.000000");
        expect(milkBal?.["signedBookValue"]).toBe("1250.000000");
        expect(milkBal?.["avgUnitCost"]).toBe("25.0000000000");
        const deficit = await migratorPrisma.negativeStockDeficit.findFirstOrThrow({
            where: { organizationId: ownerTenant.organizationId, itemId: BigInt(milkId) },
        });
        expect(deficit.status).toBe("SETTLED");
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
});
//# sourceMappingURL=ks015-reconciliation.integration.spec.js.map