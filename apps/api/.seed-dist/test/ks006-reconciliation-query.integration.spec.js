"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const permissions_1 = require("../src/common/auth/permissions");
const tenant_context_1 = require("../src/database/tenant-context");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-006 Unit 3: Ledger Reconciliation (T40) & Cost-Redacted Inventory Queries (T36)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const orgsService = new organizations_service_1.OrganizationsService(appPrisma);
    const catalogService = new catalog_service_1.CatalogService(appPrisma);
    const inventoryDomain = new inventory_domain_service_1.InventoryDomainService(appPrisma);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(appPrisma);
    let userId;
    let ownerTenant;
    let staffTenant;
    let milkItemId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks006u3-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS006 U3",
            outletName: "Outlet KS006 U3",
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
            ...ownerTenant,
            role: "STAFF",
            permissions: (0, permissions_1.getPermissionsForRole)("STAFF"),
        };
        const milk = await catalogService.createItem(ownerTenant, {
            sku: "KS006U3-MILK",
            name: "Oat Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        milkItemId = BigInt(milk.id);
        await inventoryDomain.postMovements(ownerTenant, {
            operation: "PURCHASE_RECEIPT",
            idempotencyKey: "ks006u3-seed-1",
            effectiveAt: new Date("2026-12-06T11:00:00+07:00"),
            lines: [
                {
                    itemId: milkItemId,
                    direction: "IN",
                    movementType: "PURCHASE_IN",
                    qty: "1000",
                    totalCost: "30000",
                },
            ],
        });
    });
    afterAll(async () => {
        await migratorPrisma.outletItemStock.updateMany({
            where: { organizationId: ownerTenant.organizationId },
            data: { lastMovementId: null },
        });
        await (0, cleanup_ledger_1.deleteTestOrgStockMovements)(migratorPrisma, [ownerTenant.organizationId]);
        await migratorPrisma.inventoryTransaction.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.outletItemStock.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.item.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.outletMembership.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.organizationMembership.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.outlet.deleteMany({
            where: { organizationId: ownerTenant.organizationId },
        });
        await migratorPrisma.organization.deleteMany({
            where: { id: ownerTenant.organizationId },
        });
        await migratorPrisma.user.deleteMany({ where: { id: userId } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T36: listBalances and listMovements include costs for OWNER and completely omit them for STAFF", async () => {
        const ownerBalances = await inventoryQuery.listBalances(ownerTenant);
        expect(ownerBalances.items).toHaveLength(1);
        expect(ownerBalances.items[0]["avgUnitCost"]).toBe("30.0000000000");
        expect(ownerBalances.items[0]["signedBookValue"]).toBe("30000.000000");
        const staffBalances = await inventoryQuery.listBalances(staffTenant);
        expect(staffBalances.items).toHaveLength(1);
        expect(staffBalances.items[0]["currentQty"]).toBe("1000.000000");
        expect("avgUnitCost" in staffBalances.items[0]).toBe(false);
        expect("signedBookValue" in staffBalances.items[0]).toBe(false);
        expect("lastKnownCost" in staffBalances.items[0]).toBe(false);
        const staffMovements = await inventoryQuery.listMovements(staffTenant, { itemId: milkItemId });
        expect(staffMovements.items).toHaveLength(1);
        expect("valueDelta" in staffMovements.items[0]).toBe(false);
        expect("unitCostSnapshot" in staffMovements.items[0]).toBe(false);
    });
    it("T40: reconcileOutletLedger reports consistent when matching, and flags mismatch WITHOUT silent auto-repair", async () => {
        const cleanReport = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(cleanReport.isConsistent).toBe(true);
        expect(cleanReport.discrepancies).toEqual([]);
        // Simulate external projection corruption directly via migrator role (bypassing InventoryDomainService)
        await migratorPrisma.outletItemStock.update({
            where: { outletId_itemId: { outletId: ownerTenant.outletId, itemId: milkItemId } },
            data: { currentQty: "1050.000000" },
        });
        const mismatchReport = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(mismatchReport.isConsistent).toBe(false);
        expect(mismatchReport.discrepancies).toHaveLength(1);
        expect(mismatchReport.discrepancies[0]).toEqual({
            itemId: milkItemId.toString(),
            projectedQty: "1050.000000",
            ledgerQty: "1000.000000",
            qtyDiff: "50.000000",
            projectedValue: "30000.000000",
            ledgerValue: "30000.000000",
            valueDiff: "0.000000",
        });
        // Verify reconciliation did NOT silently repair the balance or append any ledger row
        const afterCheck = await (0, tenant_context_1.withTenantContext)(appPrisma, ownerTenant.organizationId, async (tx) => {
            const bal = await tx.outletItemStock.findUnique({
                where: { outletId_itemId: { outletId: ownerTenant.outletId, itemId: milkItemId } },
            });
            const mvCount = await tx.stockMovement.count({ where: { itemId: milkItemId } });
            return { bal, mvCount };
        });
        expect(afterCheck.bal?.currentQty.toFixed(6)).toBe("1050.000000");
        expect(afterCheck.mvCount).toBe(1);
    });
});
//# sourceMappingURL=ks006-reconciliation-query.integration.spec.js.map