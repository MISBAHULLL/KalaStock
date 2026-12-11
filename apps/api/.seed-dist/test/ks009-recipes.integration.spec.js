"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-009 Unit 2: Recipe Lifecycle, Org Publication Lock, Event-Time BOM & Deactivation Guard (T06, T08, T23, T33)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    let userId;
    let tenant;
    let beansId;
    let sugarId;
    let syrupId;
    let espressoId;
    let latteId;
    let cycAId;
    let cycBId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks009-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS009",
            outletName: "Outlet KS009",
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
        beansId = (await catalogService.createItem(tenant, {
            sku: "KS009-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        sugarId = (await catalogService.createItem(tenant, {
            sku: "KS009-SUGAR",
            name: "Sugar",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        syrupId = (await catalogService.createItem(tenant, {
            sku: "KS009-SYRUP",
            name: "Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        espressoId = (await catalogService.createItem(tenant, {
            sku: "KS009-ESPRESSO",
            name: "Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        latteId = (await catalogService.createItem(tenant, {
            sku: "KS009-LATTE",
            name: "Vanilla Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        })).id;
        cycAId = (await catalogService.createItem(tenant, {
            sku: "KS009-CYCA",
            name: "Cycle Item A",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "gram",
        })).id;
        cycBId = (await catalogService.createItem(tenant, {
            sku: "KS009-CYCB",
            name: "Cycle Item B",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "gram",
        })).id;
    });
    afterAll(async () => {
        const orgId = tenant.organizationId;
        await migratorPrisma.recipeIngredient.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.recipe.deleteMany({ where: { organizationId: orgId } });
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
    it("T06: concurrent circular publication (A->B and B->A) allows at most one and rejects the cycle with 422 CIRCULAR_RECIPE", async () => {
        const draftA = await recipesService.createDraft(tenant, {
            outputItemId: cycAId,
            yieldQty: "100",
            ingredients: [{ componentItemId: cycBId, netQty: "50", wastePct: "0" }],
        });
        const draftB = await recipesService.createDraft(tenant, {
            outputItemId: cycBId,
            yieldQty: "100",
            ingredients: [{ componentItemId: cycAId, netQty: "50", wastePct: "0" }],
        });
        const settled = await Promise.allSettled([
            recipesService.publishRecipe(tenant, BigInt(draftA.id), {
                effectiveFrom: "2026-12-06T08:00:00+07:00",
            }),
            recipesService.publishRecipe(tenant, BigInt(draftB.id), {
                effectiveFrom: "2026-12-06T08:00:00+07:00",
            }),
        ]);
        const fulfilled = settled.filter((r) => r.status === "fulfilled");
        const rejected = settled.filter((r) => r.status === "rejected");
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(rejected[0].reason).toMatchObject({
            code: contracts_1.ERROR_CODES.CIRCULAR_RECIPE,
            statusCode: 422,
        });
    });
    it("T08, T23 & T33: stocked boundary, published immutability, historical event-time version, and item deactivation guard", async () => {
        const syrupV1 = await recipesService.createDraft(tenant, {
            outputItemId: syrupId,
            yieldQty: "1000",
            ingredients: [{ componentItemId: sugarId, netQty: "500", wastePct: "0" }],
        });
        await recipesService.publishRecipe(tenant, BigInt(syrupV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        const espressoV1 = await recipesService.createDraft(tenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
        });
        await recipesService.publishRecipe(tenant, BigInt(espressoV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        // T23: Published composition is immutable
        await expect(recipesService.updateDraft(tenant, BigInt(espressoV1.id), { yieldQty: "2" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, statusCode: 409 });
        // T33: Item used in active PUBLISHED recipe cannot be deactivated
        await expect(catalogService.updateItem(tenant, BigInt(beansId), { isActive: false })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 409 });
        const latteV1 = await recipesService.createDraft(tenant, {
            outputItemId: latteId,
            yieldQty: "1",
            ingredients: [
                { componentItemId: syrupId, netQty: "20", wastePct: "0" },
                { componentItemId: espressoId, netQty: "1", wastePct: "0" },
            ],
        });
        await recipesService.publishRecipe(tenant, BigInt(latteV1.id), {
            effectiveFrom: "2026-12-06T08:00:00+07:00",
        });
        // Publish Espresso v2 (20g beans) effective at 12:00
        const espressoV2 = await recipesService.createDraft(tenant, {
            outputItemId: espressoId,
            yieldQty: "1",
            ingredients: [{ componentItemId: beansId, netQty: "20", wastePct: "0" }],
        });
        await recipesService.publishRecipe(tenant, BigInt(espressoV2.id), {
            effectiveFrom: "2026-12-06T12:00:00+07:00",
        });
        // T08 & T23: Historical sale at 10:00 resolves Espresso v1 (3 x 18g = 54g) + stops at STOCKED Syrup (60 ml, NO Sugar!)
        const at10 = await recipesService.resolveConsumptionAtEventTime(tenant, BigInt(latteId), "3", new Date("2026-12-06T10:00:00+07:00"));
        expect(at10.leaves).toEqual([
            { itemId: beansId, qty: "54.000000" },
            { itemId: syrupId, qty: "60.000000" },
        ].sort((a, b) => (a.itemId < b.itemId ? -1 : 1)));
        // T23 boundary: Sale at exact 12:00 resolves Espresso v2 (3 x 20g = 60g) + Syrup 60 ml
        const at12 = await recipesService.resolveConsumptionAtEventTime(tenant, BigInt(latteId), "3", new Date("2026-12-06T12:00:00+07:00"));
        expect(at12.leaves).toEqual([
            { itemId: beansId, qty: "60.000000" },
            { itemId: syrupId, qty: "60.000000" },
        ].sort((a, b) => (a.itemId < b.itemId ? -1 : 1)));
    });
});
//# sourceMappingURL=ks009-recipes.integration.spec.js.map