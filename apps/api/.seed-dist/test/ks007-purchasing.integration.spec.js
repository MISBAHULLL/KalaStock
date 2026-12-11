"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const tenant_context_1 = require("../src/database/tenant-context");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const suppliers_service_1 = require("../src/modules/purchasing/suppliers.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-007 Unit 2: Opening Balance, Purchase Draft, Conversion Snapshot & WMA Receipt (T03, T04, T40)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryDomain = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const suppliersService = new suppliers_service_1.SuppliersService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryDomain);
    const purchasesService = new purchases_service_1.PurchasesService(prismaLike, inventoryDomain);
    let userId;
    let tenant;
    let milkItemId;
    let cartonConvId;
    let supplierId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks007-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS007",
            outletName: "Outlet KS007",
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
        const milk = await catalogService.createItem(tenant, {
            sku: "KS007-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        milkItemId = BigInt(milk.id);
        const conv = await catalogService.createUnitConversion(tenant, milkItemId, {
            unitName: "Karton 12L",
            toBaseMultiplier: "12000",
        });
        cartonConvId = conv.id;
        const supplier = await suppliersService.createSupplier(tenant, { name: "PT Dairy Nusantara" });
        supplierId = supplier.id;
    });
    afterAll(async () => {
        await migratorPrisma.purchaseItem.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.purchase.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.supplier.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
        await migratorPrisma.itemUnitConversion.deleteMany({
            where: { organizationId: tenant.organizationId },
        });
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
    it("T03 & T04: Opening 6000 ml @20 + Purchase 2 cartons (24000 ml) @456000 -> 30000 ml, V=576000, WMA=19.20", async () => {
        // 1. Opening balance: 6,000 ml @ Rp20 = Rp120,000
        await openingService.postOpeningBalance(tenant, "ks007-opening-1", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [{ itemId: milkItemId.toString(), quantity: "6000", totalCost: "120000.00" }],
        });
        // 2. Purchase draft: 2 cartons x 12,000 ml = 24,000 ml @ Rp456,000 (MUST NOT affect stock yet!)
        const draft = await purchasesService.createDraft(tenant, {
            supplierId,
            invoiceNo: "INV-2026-001",
            receivedAt: "2026-12-06T08:00:00+07:00",
            lines: [
                {
                    itemId: milkItemId.toString(),
                    unitConversionId: cartonConvId,
                    quantity: "2",
                    totalCost: "456000.00",
                },
            ],
        });
        expect(draft.status).toBe("DRAFT");
        expect(draft.warnings).toEqual([]);
        expect(draft.items[0]["baseQtyAdded"]).toBe("24000.000000");
        expect(draft.items[0]["conversionSnapshot"]).toBe("12000.000000");
        // Verify BR-PUR: Draft did not alter balance (still 6,000 ml)
        const beforePost = await (0, tenant_context_1.withTenantContext)(appPrisma, tenant.organizationId, (tx) => tx.outletItemStock.findUnique({
            where: { outletId_itemId: { outletId: tenant.outletId, itemId: milkItemId } },
        }));
        expect(beforePost?.currentQty.toFixed(6)).toBe("6000.000000");
        // 3. Post receipt atomically -> triggers WMA
        const posted = await purchasesService.postReceipt(tenant, BigInt(draft.id), "ks007-purchase-post-1");
        expect(posted.status).toBe("POSTED");
        expect(posted.posting.movements[0]?.qtyDelta).toBe("24000.000000");
        expect(posted.posting.movements[0]?.unitCostSnapshot).toBe("19.0000000000");
        // Verify T04 / AC-003 exact WMA in PostgreSQL
        const afterPost = await (0, tenant_context_1.withTenantContext)(appPrisma, tenant.organizationId, (tx) => tx.outletItemStock.findUnique({
            where: { outletId_itemId: { outletId: tenant.outletId, itemId: milkItemId } },
        }));
        expect(afterPost?.currentQty.toFixed(6)).toBe("30000.000000");
        expect(afterPost?.signedBookValue.toFixed(6)).toBe("576000.000000");
        expect(afterPost?.avgUnitCost?.toFixed(10)).toBe("19.2000000000");
        // Posting the already-POSTED purchase again with a different idempotency key must be rejected (409)
        await expect(purchasesService.postReceipt(tenant, BigInt(draft.id), "ks007-purchase-post-new-key")).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, statusCode: 409 });
        // FR-PUR-011: Duplicate invoiceNo produces a warning (does NOT block creation)
        const dupInvoiceDraft = await purchasesService.createDraft(tenant, {
            supplierId,
            invoiceNo: "INV-2026-001",
            receivedAt: "2026-12-06T09:00:00+07:00",
            lines: [{ itemId: milkItemId.toString(), quantity: "100", totalCost: "2000.00" }],
        });
        expect(dupInvoiceDraft.warnings).toHaveLength(1);
        expect(dupInvoiceDraft.warnings[0]?.code).toBe("DUPLICATE_INVOICE");
        // T40: Ledger reconciliation must confirm 100% consistency
        const recon = await inventoryQuery.reconcileOutletLedger(tenant);
        expect(recon.isConsistent).toBe(true);
        expect(recon.discrepancies).toEqual([]);
    });
});
//# sourceMappingURL=ks007-purchasing.integration.spec.js.map