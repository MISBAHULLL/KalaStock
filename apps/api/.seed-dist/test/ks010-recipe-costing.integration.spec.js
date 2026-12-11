"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-010 Unit 2: Read-Only Current Recipe Costing, T08 Boundary, T32 Margin States, T36 RBAC & T38 Zero Mutation", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    let userId;
    let ownerTenant;
    let staffTenant;
    let beansId;
    let sugarId;
    let syrupId;
    let espressoId;
    let latteId;
    let mysteryRawId;
    let draftMenuId;
    let zeroPriceMenuId;
    let waterId;
    let iceWaterMenuId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks010-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS010",
            outletName: "Outlet KS010",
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
            sku: "KS010-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        sugarId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-SUGAR",
            name: "White Sugar",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        syrupId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-SYRUP",
            name: "Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        espressoId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-ESPRESSO",
            name: "Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        latteId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-LATTE",
            name: "Vanilla Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "25000.00",
        })).id;
        mysteryRawId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-MATCHA",
            name: "Ceremonial Matcha",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        draftMenuId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-MATCHA-LATTE",
            name: "Matcha Draft",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "30000.00",
        })).id;
        zeroPriceMenuId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-COMPLIMENTARY",
            name: "Tester Shot",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "0.00",
        })).id;
        waterId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-WATER",
            name: "Filtered Water",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        iceWaterMenuId = (await catalogService.createItem(ownerTenant, {
            sku: "KS010-ICE-WATER",
            name: "Mineral Glass",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "5000.00",
        })).id;
        // Seed opening balances:
        // - Beans: 1000g @ Rp200/g
        // - Sugar: 1000g @ Rp10/g
        // - Vanilla Syrup (STOCKED): 500ml @ Rp25/ml
        // - Filtered Water: 10000ml @ Rp0/ml (legitimate zero-cost receipt, T32)
        await openingService.postOpeningBalance(ownerTenant, "ks010-opening-1", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: beansId, quantity: "1000", totalCost: "200000.00" },
                { itemId: sugarId, quantity: "1000", totalCost: "10000.00" },
                { itemId: syrupId, quantity: "500", totalCost: "12500.00" },
                { itemId: waterId, quantity: "10000", totalCost: "0.00" },
            ],
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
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
    it("T08, T36 & T38: Vanilla Latte costing stops at STOCKED syrup, computes ACTUAL margin, blocks STAFF, and mutates ZERO ledger/stock", async () => {
        const syrupRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: syrupId,
            yieldQty: "1000",
            ingredients: [{ componentItemId: sugarId, netQty: "500", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(syrupRecipe.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        const espressoRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espressoRecipe.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        const latteRecipe = await recipesService.createDraft(ownerTenant, {
            outputItemId: latteId,
            yieldQty: "1",
            ingredients: [
                { componentItemId: syrupId, netQty: "20", wastePct: "0" }, // 20ml * Rp25 = Rp500 (stops at STOCKED syrup!)
                { componentItemId: espressoId, netQty: "1", wastePct: "0" }, // 18g * Rp200 = Rp3600 (expands MTO espresso!)
            ],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(latteRecipe.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        // Snapshot ledger & balance state before read-only preview (T38)
        const txCountBefore = await migratorPrisma.inventoryTransaction.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        const mvCountBefore = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        // T36: STAFF without cost.read is strictly denied 403
        await expect(recipesService.estimateRecipeCost(staffTenant, BigInt(latteRecipe.id), new Date("2026-12-06T10:00:00+07:00"))).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        // OWNER with cost.read receives exact read-only estimate
        const cost = await recipesService.estimateRecipeCost(ownerTenant, BigInt(latteRecipe.id), new Date("2026-12-06T10:00:00+07:00"));
        expect(cost.readOnly).toBe(true);
        expect(cost.costCompleteness).toBe("COMPLETE_ACTUAL");
        expect(cost.totalBatchCost).toBe("4100.000000");
        expect(cost.unitCostDisplay).toBe("4100.00");
        expect(cost.margin).toEqual({
            marginStatus: "ACTUAL",
            sellingPrice: "25000.00",
            ingredientMargin: "20900.00",
            ingredientMarginPct: "83.60",
            foodCostPct: "16.40",
        });
        // T08: Leaves are ONLY Beans and Syrup (Sugar NOT expanded)
        expect(cost.components.map((c) => c.itemId).sort()).toEqual([beansId, syrupId].sort());
        // T38: Zero stock/ledger mutations occurred
        const txCountAfter = await migratorPrisma.inventoryTransaction.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        const mvCountAfter = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        expect(txCountAfter).toBe(txCountBefore);
        expect(mvCountAfter).toBe(mvCountBefore);
    });
    it("T32 & T34: DRAFT preview transitions INCOMPLETE -> ESTIMATED via cost reference, handles Revenue 0 (N/A) and valid zero cost", async () => {
        // 1. Draft recipe with uncosted Matcha -> INCOMPLETE / UNCOSTED
        const matchaDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: draftMenuId,
            yieldQty: "1",
            ingredients: [{ componentItemId: mysteryRawId, netQty: "10", wastePct: "0" }],
        });
        const uncosted = await recipesService.estimateRecipeCost(ownerTenant, BigInt(matchaDraft.id), new Date("2026-12-06T10:00:00+07:00"));
        expect(uncosted.recipeStatus).toBe("DRAFT");
        expect(uncosted.costCompleteness).toBe("INCOMPLETE");
        expect(uncosted.unitCost).toBeNull();
        expect(uncosted.margin.marginStatus).toBe("UNCOSTED");
        expect(uncosted.missingItemIds).toEqual([mysteryRawId]);
        // 2. Set cost reference (T34: no stock movement created!) -> ESTIMATED via COST_REFERENCE
        await catalogService.setCostReference(ownerTenant, BigInt(mysteryRawId), {
            unitCost: "600",
            reason: "Quotation supplier Matcha",
            effectiveAt: "2026-12-06T09:00:00+07:00",
        });
        await catalogService.setCostReference(ownerTenant, BigInt(mysteryRawId), {
            unitCost: "750",
            reason: "Updated supplier quote",
            effectiveAt: "2026-12-06T09:30:00+07:00",
        });
        const estimated = await recipesService.estimateRecipeCost(ownerTenant, BigInt(matchaDraft.id), new Date("2026-12-06T10:00:00+07:00"));
        expect(estimated.costCompleteness).toBe("ESTIMATED");
        expect(estimated.components[0]?.source).toBe("COST_REFERENCE");
        expect(estimated.unitCostDisplay).toBe("7500.00"); // 10g * latest 750
        expect(estimated.margin).toEqual({
            marginStatus: "ESTIMATED",
            sellingPrice: "30000.00",
            ingredientMargin: "22500.00",
            ingredientMarginPct: "75.00",
            foodCostPct: "25.00",
        });
        // 3. T32: Revenue 0 -> NOT_APPLICABLE (no divide-by-zero)
        const zeroPriceDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: zeroPriceMenuId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
        });
        const zeroRev = await recipesService.estimateRecipeCost(ownerTenant, BigInt(zeroPriceDraft.id), new Date("2026-12-06T10:00:00+07:00"));
        expect(zeroRev.costCompleteness).toBe("COMPLETE_ACTUAL");
        expect(zeroRev.unitCostDisplay).toBe("3600.00");
        expect(zeroRev.margin.marginStatus).toBe("NOT_APPLICABLE");
        expect(zeroRev.margin.foodCostPct).toBeNull();
        // 4. T32: Valid zero cost (Filtered Water @ Rp0/ml) -> ACTUAL 0.00% food cost, 100.00% margin
        const iceWaterDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: iceWaterMenuId,
            yieldQty: "1",
            ingredients: [{ componentItemId: waterId, netQty: "250", wastePct: "0" }],
        });
        const zeroCost = await recipesService.estimateRecipeCost(ownerTenant, BigInt(iceWaterDraft.id), new Date("2026-12-06T10:00:00+07:00"));
        expect(zeroCost.costCompleteness).toBe("COMPLETE_ACTUAL");
        expect(zeroCost.unitCostDisplay).toBe("0.00");
        expect(zeroCost.margin).toEqual({
            marginStatus: "ACTUAL",
            sellingPrice: "5000.00",
            ingredientMargin: "5000.00",
            ingredientMarginPct: "100.00",
            foodCostPct: "0.00",
        });
    });
});
//# sourceMappingURL=ks010-recipe-costing.integration.spec.js.map