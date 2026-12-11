"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const production_service_1 = require("../src/modules/production/production.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-011 Unit 2: Production Batches, Output Residual (T09), Failed Batch Loss (T10), Locked Input Guard (T22) & Reconciliation (T40)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const productionService = new production_service_1.ProductionService(prismaLike, inventoryService, recipesService);
    let userId;
    let ownerTenant;
    let staffTenant;
    let sugarId;
    let extractId;
    let syrupId;
    let syrupRecipeId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks011-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS011",
            outletName: "Outlet KS011",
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
        sugarId = (await catalogService.createItem(ownerTenant, {
            sku: "KS011-SUGAR",
            name: "Granulated Sugar",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        extractId = (await catalogService.createItem(ownerTenant, {
            sku: "KS011-EXTRACT",
            name: "Vanilla Bean Extract",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        syrupId = (await catalogService.createItem(ownerTenant, {
            sku: "KS011-SYRUP",
            name: "House Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        // Seed opening balances:
        // - Sugar: 2000 g @ Rp20/g = Rp40,000
        // - Vanilla Extract: 400 ml @ Rp100/ml = Rp40,000
        await openingService.postOpeningBalance(ownerTenant, "ks011-opening-1", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: sugarId, quantity: "2000", totalCost: "40000.00" },
                { itemId: extractId, quantity: "400", totalCost: "40000.00" },
            ],
        });
        // Publish Vanilla Syrup recipe (yield 1000 ml -> 630 g Sugar + 120 ml Extract = Rp12,600 + Rp12,000 = Rp24,600)
        const draftRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: syrupId,
            yieldQty: "1000",
            ingredients: [
                { componentItemId: sugarId, netQty: "630", wastePct: "0" },
                { componentItemId: extractId, netQty: "120", wastePct: "0" },
            ],
        });
        const publishedRecipe = await recipesService.publishRecipe(ownerTenant, BigInt(draftRecipe.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        syrupRecipeId = publishedRecipe.id;
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.productionBatchInput.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.productionBatch.deleteMany({ where: { organizationId: orgId } });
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
    it("T09, T21, T36 & T40: posting 900 ml yield from Rp24,600 inputs sets Syrup WMA=27.3333333333 with exact Rp24,600 book value & reconciles ledger", async () => {
        const draft = await productionService.createDraft(ownerTenant, {
            recipeId: syrupRecipeId,
            expectedYieldQty: "1000",
            producedAt: "2026-12-06T09:00:00+07:00",
        });
        expect(draft.status).toBe("DRAFT");
        expect(draft.inputs).toHaveLength(2);
        const posted = await productionService.postBatch(ownerTenant, BigInt(draft.id), "ks011-prod-t09", { actualYieldQty: "900" });
        expect(posted.outcome).toBe("PRODUCED");
        expect(posted.batch.status).toBe("POSTED");
        expect(posted.batch.actualYieldQty).toBe("900.000000");
        expect(posted.batch.totalCost).toBe("24600.000000");
        expect(posted.yieldVarianceQty).toBe("-100.000000");
        expect(posted.outputUnitCost).toBe("27.3333333333");
        expect(posted.productionLoss).toBe("0.000000");
        expect(posted.posting.movements.map((m) => m.movementType)).toEqual([
            "PRODUCTION_OUT",
            "PRODUCTION_OUT",
            "PRODUCTION_IN",
        ]);
        // Verify Syrup stock projection preserves exact Rp24,600.000000 residual
        const balances = await inventoryQuery.listBalances(ownerTenant);
        const syrupBal = balances.items.find((b) => b.itemId === syrupId);
        const sugarBal = balances.items.find((b) => b.itemId === sugarId);
        const extractBal = balances.items.find((b) => b.itemId === extractId);
        expect(syrupBal?.currentQty).toBe("900.000000");
        expect(syrupBal?.signedBookValue).toBe("24600.000000");
        expect(syrupBal?.avgUnitCost).toBe("27.3333333333");
        expect(sugarBal?.currentQty).toBe("1370.000000"); // 2000 - 630
        expect(extractBal?.currentQty).toBe("280.000000"); // 400 - 120
        // T21: Idempotent replay with same key & payload returns replay without extra movements
        const replay = await productionService.postBatch(ownerTenant, BigInt(draft.id), "ks011-prod-t09", { actualYieldQty: "900" });
        expect(replay.posting.idempotentReplay).toBe(true);
        // Finalized batch cannot be posted again with a different key
        await expect(productionService.postBatch(ownerTenant, BigInt(draft.id), "ks011-prod-t09-newkey", {
            actualYieldQty: "900",
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, statusCode: 409 });
        // T36: STAFF listing batches sees quantities but ZERO cost fields
        const staffList = await productionService.listBatches(staffTenant);
        expect(staffList[0]?.totalCost).toBeUndefined();
        expect(staffList[0]?.inputs[0]?.totalCost).toBeUndefined();
        // T40: Ledger sums match balance projections
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
    it("T10: failed production (actualYieldQty = 0) consumes actual inputs as loss with ZERO PRODUCTION_IN", async () => {
        const failedDraft = await productionService.createDraft(ownerTenant, {
            recipeId: syrupRecipeId,
            expectedYieldQty: "1000",
            producedAt: "2026-12-06T10:00:00+07:00",
            inputs: [
                { itemId: sugarId, consumedQty: "100" }, // 100 * 20 = 2000
                { itemId: extractId, consumedQty: "20" }, // 20 * 100 = 2000
            ],
        });
        const failedResult = await productionService.postBatch(ownerTenant, BigInt(failedDraft.id), "ks011-prod-t10-fail", { actualYieldQty: "0" });
        expect(failedResult.outcome).toBe("FAILED_LOSS");
        expect(failedResult.batch.status).toBe("FAILED");
        expect(failedResult.batch.actualYieldQty).toBe("0.000000");
        expect(failedResult.batch.totalCost).toBe("4000.000000");
        expect(failedResult.outputUnitCost).toBeNull();
        expect(failedResult.productionLoss).toBe("4000.000000");
        expect(failedResult.posting.movements.map((m) => m.movementType)).toEqual([
            "PRODUCTION_OUT",
            "PRODUCTION_OUT",
        ]);
        const balances = await inventoryQuery.listBalances(ownerTenant);
        const syrupBal = balances.items.find((b) => b.itemId === syrupId);
        const sugarBal = balances.items.find((b) => b.itemId === sugarId);
        const extractBal = balances.items.find((b) => b.itemId === extractId);
        // Output Syrup unchanged at 900 ml / Rp24,600 while Sugar & Extract were consumed
        expect(syrupBal?.currentQty).toBe("900.000000");
        expect(syrupBal?.signedBookValue).toBe("24600.000000");
        expect(sugarBal?.currentQty).toBe("1270.000000"); // 1370 - 100
        expect(extractBal?.currentQty).toBe("260.000000"); // 280 - 20
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
    it("T22: production validates locked input stock and atomically rolls back if any input is insufficient", async () => {
        const oversizedDraft = await productionService.createDraft(ownerTenant, {
            recipeId: syrupRecipeId,
            expectedYieldQty: "5000",
            producedAt: "2026-12-06T11:00:00+07:00",
            inputs: [
                { itemId: sugarId, consumedQty: "100" }, // sufficient (1270 available)
                { itemId: extractId, consumedQty: "999" }, // INSUFFICIENT (only 260 available!)
            ],
        });
        await expect(productionService.postBatch(ownerTenant, BigInt(oversizedDraft.id), "ks011-prod-t22-insuff", { actualYieldQty: "5000" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.INSUFFICIENT_STOCK, statusCode: 422 });
        // Sugar must NOT have been partially deducted, and batch must remain DRAFT
        const balances = await inventoryQuery.listBalances(ownerTenant);
        expect(balances.items.find((b) => b.itemId === sugarId)?.currentQty).toBe("1270.000000");
        expect(balances.items.find((b) => b.itemId === extractId)?.currentQty).toBe("260.000000");
        const persisted = await migratorPrisma.productionBatch.findUnique({
            where: { id: BigInt(oversizedDraft.id) },
        });
        expect(persisted?.status).toBe("DRAFT");
        expect(persisted?.inventoryTransactionId).toBeNull();
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
});
//# sourceMappingURL=ks011-production.integration.spec.js.map