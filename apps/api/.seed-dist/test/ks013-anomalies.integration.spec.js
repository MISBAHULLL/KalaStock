"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const anomalies_service_1 = require("../src/modules/anomalies/anomalies.service");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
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
describe("KS-013 Unit 2: Anomaly Center, Separated Statuses (FR-NEG-010..012), Investigation Audit & Cost Redaction (T36)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const purchasesService = new purchases_service_1.PurchasesService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const anomaliesService = new anomalies_service_1.AnomaliesService(prismaLike);
    let userId;
    let ownerTenant;
    let staffTenant;
    let milkId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks013-a-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS013 Anomalies",
            outletName: "Outlet Anomalies",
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
        milkId = (await catalogService.createItem(ownerTenant, {
            sku: "KS013A-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        await openingService.postOpeningBalance(ownerTenant, "ks013a-open", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [{ itemId: milkId, quantity: "500", totalCost: "10000.00" }],
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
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
    it("FR-NEG-010..012, FR-ADJ-009 & T36: lists separated deficit/cost/investigation statuses, redacts STAFF costs, audits OPEN->INVESTIGATING->RESOLVED, and blocks modifying RESOLVED", async () => {
        // 1. Trigger negative stock (-150 ml @20)
        await salesService.postManualSale(ownerTenant, "ks013a-sale-1", {
            externalReceiptNo: "ANOM-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [{ itemId: milkId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        const beforeSettle = await anomaliesService.listAnomalies(ownerTenant);
        expect(beforeSettle).toHaveLength(1);
        expect(beforeSettle[0]?.deficitStatus).toBe("OPEN");
        expect(beforeSettle[0]?.costStatus).toBe("PROVISIONAL");
        expect(beforeSettle[0]?.investigationStatus).toBe("OPEN");
        // 2. Settle deficit via purchase receipt (1000 ml @25)
        const draft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Dairy",
            receivedAt: "2026-12-06T11:00:00+07:00",
            lines: [{ itemId: milkId, quantity: "1000", totalCost: "25000.00" }],
        });
        await purchasesService.postReceipt(ownerTenant, BigInt(draft.id), "ks013a-pur-1");
        // FR-NEG-012: Deficit & cost are settled/final, but investigationStatus MUST still be OPEN!
        const afterSettleOwner = await anomaliesService.listAnomalies(ownerTenant);
        const anomaly = afterSettleOwner[0];
        expect(anomaly.deficitStatus).toBe("SETTLED");
        expect(anomaly.costStatus).toBe("FINAL");
        expect(anomaly.investigationStatus).toBe("OPEN");
        expect(anomaly.deficits[0]?.settlements).toHaveLength(1);
        expect(anomaly.deficits[0]?.settlements[0]?.receiptValue).toBe("3750.000000");
        expect(anomaly.deficits[0]?.settlements[0]?.costAdjustmentAmount).toBe("750.000000");
        // T36: STAFF sees quantities & statuses, ZERO cost fields
        const afterSettleStaff = await anomaliesService.listAnomalies(staffTenant);
        expect(afterSettleStaff[0]?.deficits[0]?.originalQty).toBe("150.000000");
        expect(afterSettleStaff[0]?.deficits[0]?.provisionalUnitCost).toBeUndefined();
        expect(afterSettleStaff[0]?.deficits[0]?.settlements[0]?.receiptValue).toBeUndefined();
        expect(afterSettleStaff[0]?.deficits[0]?.settlements[0]?.costAdjustmentAmount).toBeUndefined();
        // 3. Investigate OPEN -> INVESTIGATING -> RESOLVED (with immutable audit_logs)
        const investigating = await anomaliesService.investigateAnomaly(ownerTenant, BigInt(anomaly.id), {
            investigationStatus: "INVESTIGATING",
            reason: "Mengecek nota pembelian susu pagi yang terlambat diinput",
        }, "corr-anom-1");
        expect(investigating.investigationStatus).toBe("INVESTIGATING");
        expect(investigating.resolvedAt).toBeNull();
        const resolved = await anomaliesService.investigateAnomaly(ownerTenant, BigInt(anomaly.id), {
            investigationStatus: "RESOLVED",
            reason: "Nota pembelian PT Dairy sudah diposting dan defisit lunas",
        }, "corr-anom-2");
        expect(resolved.investigationStatus).toBe("RESOLVED");
        expect(resolved.resolvedAt).not.toBeNull();
        expect(resolved.resolvedBy).toBe(ownerTenant.userId.toString());
        // 4. RESOLVED anomaly is immutable (409 TRANSACTION_IMMUTABLE)
        await expect(anomaliesService.investigateAnomaly(ownerTenant, BigInt(anomaly.id), {
            investigationStatus: "INVESTIGATING",
            reason: "Mencoba membuka kembali anomali final",
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TRANSACTION_IMMUTABLE, statusCode: 409 });
        // 5. Audit logs persisted atomically
        const logs = await migratorPrisma.auditLog.findMany({
            where: { organizationId: ownerTenant.organizationId, entityType: "stock_anomaly" },
            orderBy: { id: "asc" },
        });
        expect(logs.map((l) => l.action)).toEqual(["ANOMALY_INVESTIGATED", "ANOMALY_RESOLVED"]);
    });
});
//# sourceMappingURL=ks013-anomalies.integration.spec.js.map