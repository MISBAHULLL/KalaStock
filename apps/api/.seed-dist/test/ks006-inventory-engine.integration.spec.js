"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const tenant_context_1 = require("../src/database/tenant-context");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-006 Unit 2: Atomic Posting, Deterministic Locks, Idempotency & Exhaustion (T19-T21, T35)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const orgsService = new organizations_service_1.OrganizationsService(appPrisma);
    const catalogService = new catalog_service_1.CatalogService(appPrisma);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(appPrisma);
    let userId;
    let tenant;
    let itemAId;
    let itemBId;
    let itemExhaustId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks006-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS006",
            outletName: "Outlet KS006",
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
        const itemA = await catalogService.createItem(tenant, {
            sku: "KS006-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        const itemB = await catalogService.createItem(tenant, {
            sku: "KS006-BEAN",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        });
        const itemExhaust = await catalogService.createItem(tenant, {
            sku: "KS006-SYRUP",
            name: "Syrup Bottle",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "pcs",
        });
        itemAId = BigInt(itemA.id);
        itemBId = BigInt(itemB.id);
        itemExhaustId = BigInt(itemExhaust.id);
    });
    afterAll(async () => {
        await migratorPrisma.outletItemStock.updateMany({
            where: { organizationId: tenant.organizationId },
            data: { lastMovementId: null },
        });
        await (0, cleanup_ledger_1.deleteTestOrgStockMovements)(migratorPrisma, [tenant.organizationId]);
        await migratorPrisma.inventoryTransaction.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.outletItemStock.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.item.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.outletMembership.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.organizationMembership.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.outlet.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.organization.deleteMany({
            where: { id: tenant.organizationId },
        });
        await migratorPrisma.user.deleteMany({ where: { id: userId } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T19: mid-post failure rolls back inventory_transactions, stock_movements, and balance atomically", async () => {
        await expect(inventoryService.postMovements(tenant, {
            operation: "PURCHASE_RECEIPT",
            idempotencyKey: "t19-rollback-key",
            effectiveAt: new Date("2026-12-06T08:00:00+07:00"),
            lines: [
                {
                    itemId: itemAId,
                    direction: "IN",
                    movementType: "PURCHASE_IN",
                    qty: "500",
                    totalCost: "10000",
                },
            ],
            beforeCommitHook: async () => {
                throw new Error("Simulated mid-post crash");
            },
        })).rejects.toThrow("Simulated mid-post crash");
        const state = await (0, tenant_context_1.withTenantContext)(appPrisma, tenant.organizationId, async (tx) => {
            const txCount = await tx.inventoryTransaction.count({
                where: { idempotencyKey: "t19-rollback-key" },
            });
            const mvCount = await tx.stockMovement.count({ where: { itemId: itemAId } });
            const bal = await tx.outletItemStock.findUnique({
                where: { outletId_itemId: { outletId: tenant.outletId, itemId: itemAId } },
            });
            return { txCount, mvCount, bal };
        });
        expect(state.txCount).toBe(0);
        expect(state.mvCount).toBe(0);
        expect(state.bal?.currentQty.toFixed(6)).toBe("0.000000");
    });
    it("T21: concurrent duplicate idempotency requests post once; changed payload returns 409 IDEMPOTENCY_CONFLICT", async () => {
        const command = {
            operation: "OPENING_BALANCE",
            idempotencyKey: "t21-dup-key",
            effectiveAt: new Date("2026-12-06T08:05:00+07:00"),
            lines: [
                {
                    itemId: itemAId,
                    direction: "IN",
                    movementType: "OPENING_IN",
                    qty: "1000",
                    totalCost: "20000",
                },
                {
                    itemId: itemBId,
                    direction: "IN",
                    movementType: "OPENING_IN",
                    qty: "500",
                    totalCost: "50000",
                },
            ],
        };
        const results = await Promise.all([
            inventoryService.postMovements(tenant, command),
            inventoryService.postMovements(tenant, command),
            inventoryService.postMovements(tenant, command),
        ]);
        const txIds = new Set(results.map((r) => r.inventoryTransactionId));
        expect(txIds.size).toBe(1);
        expect(results.filter((r) => !r.idempotentReplay)).toHaveLength(1);
        expect(results.filter((r) => r.idempotentReplay)).toHaveLength(2);
        // Same idempotencyKey with DIFFERENT payload must throw 409 IDEMPOTENCY_CONFLICT
        await expect(inventoryService.postMovements(tenant, {
            ...command,
            lines: [
                {
                    itemId: itemAId,
                    direction: "IN",
                    movementType: "OPENING_IN",
                    qty: "9999",
                    totalCost: "20000",
                },
            ],
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.IDEMPOTENCY_CONFLICT, statusCode: 409 });
    });
    it("T20: concurrent multi-item receipts & outflows preserve deterministic sequences with zero lost updates", async () => {
        // Opposing item order ([B, A] vs [A, B]) verifies deadlock-free deterministic locking
        await Promise.all([
            inventoryService.postMovements(tenant, {
                operation: "PURCHASE_RECEIPT",
                idempotencyKey: "t20-c1",
                effectiveAt: new Date("2026-12-06T09:00:00+07:00"),
                lines: [
                    { itemId: itemBId, direction: "IN", movementType: "PURCHASE_IN", qty: "200", totalCost: "20000" },
                    { itemId: itemAId, direction: "IN", movementType: "PURCHASE_IN", qty: "300", totalCost: "6000" },
                ],
            }),
            inventoryService.postMovements(tenant, {
                operation: "WASTE",
                idempotencyKey: "t20-c2",
                effectiveAt: new Date("2026-12-06T09:01:00+07:00"),
                lines: [
                    { itemId: itemAId, direction: "OUT", movementType: "WASTE_OUT", qty: "100" },
                    { itemId: itemBId, direction: "OUT", movementType: "WASTE_OUT", qty: "50" },
                ],
            }),
            inventoryService.postMovements(tenant, {
                operation: "PURCHASE_RECEIPT",
                idempotencyKey: "t20-c3",
                effectiveAt: new Date("2026-12-06T09:02:00+07:00"),
                lines: [
                    { itemId: itemAId, direction: "IN", movementType: "PURCHASE_IN", qty: "200", totalCost: "4000" },
                ],
            }),
        ]);
        const check = await (0, tenant_context_1.withTenantContext)(appPrisma, tenant.organizationId, async (tx) => {
            const balA = await tx.outletItemStock.findUnique({
                where: { outletId_itemId: { outletId: tenant.outletId, itemId: itemAId } },
            });
            const mvsA = await tx.stockMovement.findMany({
                where: { outletId: tenant.outletId, itemId: itemAId },
                orderBy: { sequence: "asc" },
            });
            const balB = await tx.outletItemStock.findUnique({
                where: { outletId_itemId: { outletId: tenant.outletId, itemId: itemBId } },
            });
            return { balA, mvsA, balB };
        });
        // Item A: 1000 (T21) + 300 - 100 + 200 = 1400
        expect(check.balA?.currentQty.toFixed(6)).toBe("1400.000000");
        // Item B: 500 (T21) + 200 - 50 = 650
        expect(check.balB?.currentQty.toFixed(6)).toBe("650.000000");
        // Sequences on Item A must be contiguous 1, 2, 3, 4
        expect(check.mvsA.map((m) => m.sequence)).toEqual([1n, 2n, 3n, 4n]);
    });
    it("T35: final consumption on PostgreSQL removes rounding residual (Q=0, V=0, WMA=null)", async () => {
        await inventoryService.postMovements(tenant, {
            operation: "OPENING_BALANCE",
            idempotencyKey: "t35-in",
            effectiveAt: new Date("2026-12-06T10:00:00+07:00"),
            lines: [
                {
                    itemId: itemExhaustId,
                    direction: "IN",
                    movementType: "OPENING_IN",
                    qty: "3",
                    totalCost: "100",
                },
            ],
        });
        for (const idx of [1, 2, 3]) {
            await inventoryService.postMovements(tenant, {
                operation: "WASTE",
                idempotencyKey: `t35-out-${idx}`,
                effectiveAt: new Date(`2026-12-06T10:0${idx}:00+07:00`),
                lines: [{ itemId: itemExhaustId, direction: "OUT", movementType: "WASTE_OUT", qty: "1" }],
            });
        }
        const bal = await (0, tenant_context_1.withTenantContext)(appPrisma, tenant.organizationId, (tx) => tx.outletItemStock.findUnique({
            where: { outletId_itemId: { outletId: tenant.outletId, itemId: itemExhaustId } },
        }));
        expect(bal?.currentQty.toFixed(6)).toBe("0.000000");
        expect(bal?.signedBookValue.toFixed(6)).toBe("0.000000");
        expect(bal?.avgUnitCost).toBeNull();
        expect(bal?.lastKnownCost?.toFixed(10)).toBe("33.3333333333");
    });
});
//# sourceMappingURL=ks006-inventory-engine.integration.spec.js.map