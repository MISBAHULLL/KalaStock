"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const domain_1 = require("@kalastock/domain");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const tenant_context_1 = require("../src/database/tenant-context");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-005 Unit 3: Onboarding, Catalog, Unit Conversion & Cost Reference Integration (T01, T03, T34)", () => {
    const appPrisma = new client_1.PrismaClient({
        datasources: { db: { url: testDatabaseUrl } },
    });
    const migratorPrisma = new client_1.PrismaClient({
        datasources: { db: { url: migrationDatabaseUrl } },
    });
    const orgsService = new organizations_service_1.OrganizationsService(appPrisma);
    const catalogService = new catalog_service_1.CatalogService(appPrisma);
    let userAId;
    let userBId;
    let tenantA;
    let tenantB;
    let milkItemAId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const userA = await migratorPrisma.user.create({
            data: { email: `ks005-a-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        const userB = await migratorPrisma.user.create({
            data: { email: `ks005-b-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userAId = userA.id;
        userBId = userB.id;
        // Onboard two separate tenants through real OrganizationsService + RLS bootstrap as kalastock_app!
        const wsA = await orgsService.createOrganization(userAId, {
            name: "Kopi A KS005",
            outletName: "Outlet A",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        const wsB = await orgsService.createOrganization(userBId, {
            name: "Kopi B KS005",
            outletName: "Outlet B",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        tenantA = {
            userId: userAId,
            organizationId: BigInt(wsA.organizationId),
            outletId: BigInt(wsA.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
        };
        tenantB = {
            userId: userBId,
            organizationId: BigInt(wsB.organizationId),
            outletId: BigInt(wsB.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
        };
    });
    afterAll(async () => {
        const orgIds = [tenantA.organizationId, tenantB.organizationId];
        await migratorPrisma.itemCostReference.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.itemUnitConversion.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.outletItemStock.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.item.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.outletMembership.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.organizationMembership.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.outlet.deleteMany({ where: { organizationId: { in: orgIds } } });
        await migratorPrisma.organization.deleteMany({ where: { id: { in: orgIds } } });
        await migratorPrisma.user.deleteMany({ where: { id: { in: [userAId, userBId] } } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T01: CatalogService allows same SKU across organizations and rejects duplicate within same organization", async () => {
        const milkA = await catalogService.createItem(tenantA, {
            sku: "MILK-UHT-01",
            name: "Fresh Milk Full Cream",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        milkItemAId = BigInt(milkA.id);
        const milkB = await catalogService.createItem(tenantB, {
            sku: "MILK-UHT-01",
            name: "Fresh Milk Tenant B",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        expect(milkA.sku).toBe("MILK-UHT-01");
        expect(milkB.sku).toBe("MILK-UHT-01");
        await expect(catalogService.createItem(tenantA, {
            sku: "MILK-UHT-01",
            name: "Duplicate Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 409 });
    });
    it("T03: stores unit conversion per item and computes exact base unit & unit cost", async () => {
        const conversion = await catalogService.createUnitConversion(tenantA, milkItemAId, {
            unitName: "Karton 12L",
            toBaseMultiplier: "12000",
        });
        expect(conversion.toBaseMultiplier).toBe("12000.000000");
        const calc = (0, domain_1.convertPurchaseToBaseUnit)({
            purchaseQty: "2",
            toBaseMultiplier: conversion.toBaseMultiplier,
            totalCost: "456000.00",
            baseUnit: "ml",
        });
        expect(calc.baseQtyAdded).toBe("24000.000000");
        expect(calc.unitCost).toBe("19.0000000000");
    });
    it("T34 / AC-029: cost reference without stock sets lastKnownCost and creates ZERO stock_movements", async () => {
        const ref = await catalogService.setCostReference(tenantA, milkItemAId, {
            unitCost: "20.0000000000",
            reason: "Harga referensi supplier awal sebelum stok fisik masuk",
            effectiveAt: "2026-12-05T08:00:00+07:00",
        });
        expect(ref.unitCost).toBe("20.0000000000");
        // Verify directly in PostgreSQL under kalastock_app RLS context
        const verification = await (0, tenant_context_1.withTenantContext)(appPrisma, tenantA.organizationId, async (tx) => {
            const balance = await tx.outletItemStock.findUnique({
                where: { outletId_itemId: { outletId: tenantA.outletId, itemId: milkItemAId } },
            });
            const movementCount = await tx.stockMovement.count({
                where: { outletId: tenantA.outletId, itemId: milkItemAId },
            });
            return { balance, movementCount };
        });
        expect(verification.movementCount).toBe(0);
        expect(verification.balance?.currentQty.toFixed(6)).toBe("0.000000");
        expect(verification.balance?.signedBookValue.toFixed(6)).toBe("0.000000");
        expect(verification.balance?.avgUnitCost).toBeNull();
        expect(verification.balance?.lastKnownCost?.toFixed(10)).toBe("20.0000000000");
    });
});
//# sourceMappingURL=ks005-catalog.integration.spec.js.map