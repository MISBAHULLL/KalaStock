"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const tenant_context_1 = require("../src/database/tenant-context");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-002 PostgreSQL Tenant Isolation & Ledger Immutability", () => {
    // Runtime client uses least-privilege role `kalastock_app` (NOBYPASSRLS).
    const appPrisma = new client_1.PrismaClient({
        datasources: { db: { url: testDatabaseUrl } },
    });
    // Setup/teardown client uses owner role `kalastock_migrator` to seed & clean synthetic tenants.
    const migratorPrisma = new client_1.PrismaClient({
        datasources: { db: { url: migrationDatabaseUrl } },
    });
    let orgAId;
    let orgBId;
    let outletAId;
    let outletBId;
    beforeAll(async () => {
        const orgA = await migratorPrisma.organization.create({
            data: { name: "Test Cafe A" },
        });
        const orgB = await migratorPrisma.organization.create({
            data: { name: "Test Cafe B" },
        });
        orgAId = orgA.id;
        orgBId = orgB.id;
        const outletA = await migratorPrisma.outlet.create({
            data: { organizationId: orgAId, name: "Outlet A1" },
        });
        const outletB = await migratorPrisma.outlet.create({
            data: { organizationId: orgBId, name: "Outlet B1" },
        });
        outletAId = outletA.id;
        outletBId = outletB.id;
    });
    afterAll(async () => {
        await (0, cleanup_ledger_1.deleteTestOrgStockMovements)(migratorPrisma, [orgAId, orgBId]);
        await migratorPrisma.inventoryTransaction.deleteMany({
            where: { organizationId: { in: [orgAId, orgBId] } },
        });
        await migratorPrisma.item.deleteMany({
            where: { organizationId: { in: [orgAId, orgBId] } },
        });
        await migratorPrisma.outlet.deleteMany({
            where: { id: { in: [outletAId, outletBId] } },
        });
        await migratorPrisma.organization.deleteMany({
            where: { id: { in: [orgAId, orgBId] } },
        });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T01: allows same SKU across different organizations, rejects duplicate within same organization", async () => {
        const itemA = await (0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.item.create({
            data: {
                organizationId: orgAId,
                sku: "ESP-001",
                name: "Espresso Beans",
                itemType: "RAW_MATERIAL",
                fulfillmentMode: "STOCKED",
                baseUnit: "gram",
            },
        }));
        const itemB = await (0, tenant_context_1.withTenantContext)(appPrisma, orgBId, (tx) => tx.item.create({
            data: {
                organizationId: orgBId,
                sku: "ESP-001",
                name: "Espresso Beans B",
                itemType: "RAW_MATERIAL",
                fulfillmentMode: "STOCKED",
                baseUnit: "gram",
            },
        }));
        expect(itemA.sku).toBe("ESP-001");
        expect(itemB.sku).toBe("ESP-001");
        await expect((0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.item.create({
            data: {
                organizationId: orgAId,
                sku: "ESP-001",
                name: "Duplicate Espresso",
                itemType: "RAW_MATERIAL",
                fulfillmentMode: "STOCKED",
                baseUnit: "gram",
            },
        }))).rejects.toThrow();
    });
    it("T02: enforces fail-closed RLS, blocks cross-tenant read/write, and clears pooled context", async () => {
        // 1. Without tenant context, runtime role sees zero tenant rows (fail-closed)
        const noContextItems = await appPrisma.item.findMany();
        expect(noContextItems).toHaveLength(0);
        // 2. With Org A context, Org A only sees its own items (never Org B's)
        const orgAItems = await (0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.item.findMany());
        expect(orgAItems.every((item) => item.organizationId === orgAId)).toBe(true);
        // 3. With Org A context, attempting to insert a row claiming Org B is rejected by RLS WITH CHECK
        await expect((0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.item.create({
            data: {
                organizationId: orgBId,
                sku: "HACK-001",
                name: "Cross Tenant Item",
                itemType: "RAW_MATERIAL",
                fulfillmentMode: "STOCKED",
                baseUnit: "gram",
            },
        }))).rejects.toThrow();
        // 4. After transaction ends, pooled connection has no leftover app.organization_id
        const afterPoolItems = await appPrisma.item.findMany();
        expect(afterPoolItems).toHaveLength(0);
    });
    it("T25: runtime role UPDATE/DELETE/TRUNCATE on stock_movements is rejected", async () => {
        const movement = await (0, tenant_context_1.withTenantContext)(appPrisma, orgAId, async (tx) => {
            const item = await tx.item.create({
                data: {
                    organizationId: orgAId,
                    sku: "LEDGER-001",
                    name: "Sugar",
                    itemType: "RAW_MATERIAL",
                    fulfillmentMode: "STOCKED",
                    baseUnit: "gram",
                },
            });
            const invTx = await tx.inventoryTransaction.create({
                data: {
                    organizationId: orgAId,
                    outletId: outletAId,
                    operation: "OPENING_BALANCE",
                    idempotencyKey: "t25-opening",
                    payloadHash: "sha256-t25",
                    effectiveAt: new Date(),
                    postedAt: new Date(),
                },
            });
            return tx.stockMovement.create({
                data: {
                    organizationId: orgAId,
                    outletId: outletAId,
                    itemId: item.id,
                    inventoryTransactionId: invTx.id,
                    movementType: "OPENING_IN",
                    qtyDelta: "100.000000",
                    valueDelta: "2000.000000",
                    balanceAfter: "100.000000",
                    valueAfter: "2000.000000",
                    unitCostSnapshot: "20.0000000000",
                    costStatus: "FINAL",
                    sequence: 1n,
                    effectiveAt: new Date(),
                    postedAt: new Date(),
                },
            });
        });
        await expect((0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.$executeRaw `UPDATE stock_movements SET qty_delta = 999 WHERE id = ${movement.id}`)).rejects.toThrow();
        await expect((0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.$executeRaw `DELETE FROM stock_movements WHERE id = ${movement.id}`)).rejects.toThrow();
        await expect((0, tenant_context_1.withTenantContext)(appPrisma, orgAId, (tx) => tx.$executeRaw `TRUNCATE TABLE stock_movements`)).rejects.toThrow();
    });
});
//# sourceMappingURL=ks002-db-isolation.integration.spec.js.map