"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const corrections_service_1 = require("../src/modules/corrections/corrections.service");
const sales_refunds_service_1 = require("../src/modules/corrections/sales-refunds.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const waste_service_1 = require("../src/modules/reconciliation/waste.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-016 Unit 2: Sales Refunds (T28), Safe Compensating Reversals, Unsafe Reversal Guard (T29), RBAC (T36) & Reconciliation (T40)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const purchasesService = new purchases_service_1.PurchasesService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const wasteService = new waste_service_1.WasteService(prismaLike, inventoryService, recipesService);
    const refundsService = new sales_refunds_service_1.SalesRefundsService(prismaLike);
    const correctionsService = new corrections_service_1.CorrectionsService(prismaLike, inventoryService);
    let userId;
    let ownerTenant;
    let staffTenant;
    let beansId;
    let milkId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks016-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS016 Corrections",
            outletName: "Outlet Corrections",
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
            sku: "KS016-BEANS",
            name: "Arabica Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        })).id;
        milkId = (await catalogService.createItem(ownerTenant, {
            sku: "KS016-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        await openingService.postOpeningBalance(ownerTenant, "ks016-open", {
            effectiveAt: "2026-12-06T07:00:00+07:00",
            lines: [
                { itemId: beansId, quantity: "500", totalCost: "100000.00" }, // @200/g
                { itemId: milkId, quantity: "500", totalCost: "10000.00" }, // @20/ml
            ],
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.correctionRequest.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesRefund.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.wasteRecord.deleteMany({ where: { organizationId: orgId } });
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
    it("T28: refund after preparation adjusts revenue with ZERO inventory return, blocks over-refund, and writes audit log", async () => {
        const sale = await salesService.postManualSale(ownerTenant, "ks016-sale-t28", {
            externalReceiptNo: "REF-T28-001",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:00:00+07:00",
            items: [
                { itemId: beansId, isNonStock: false, qtySold: "20", unitPrice: "1250.00", discount: "0.00" },
            ],
        });
        expect(sale.order.netRevenue).toBe("25000.00");
        const mvCountBefore = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        const beansBefore = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId)?.["currentQty"];
        expect(beansBefore).toBe("480.000000");
        // Partial refund 10,000 + remaining 15,000 -> effective net revenue = 0.00
        const ref1 = await refundsService.postRefund(ownerTenant, BigInt(sale.order.id), {
            amount: "10000.00",
            reason: "Kompensasi suhu minuman kurang panas",
        });
        expect(ref1.inventoryReturned).toBe(false);
        expect(ref1.effectiveNetRevenueAfterRefunds).toBe("15000.00");
        const ref2 = await refundsService.postRefund(ownerTenant, BigInt(sale.order.id), {
            amount: "15000.00",
            reason: "Pelunasan refund penuh setelah persiapan",
        });
        expect(ref2.totalRefunded).toBe("25000.00");
        expect(ref2.effectiveNetRevenueAfterRefunds).toBe("0.00");
        // Over-refund rejected 422
        await expect(refundsService.postRefund(ownerTenant, BigInt(sale.order.id), {
            amount: "1.00",
            reason: "Melebihi net revenue",
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 422 });
        // ZERO inventory returned & ZERO extra stock_movements!
        const mvCountAfter = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        const beansAfter = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId)?.["currentQty"];
        expect(mvCountAfter).toBe(mvCountBefore);
        expect(beansAfter).toBe("480.000000");
    });
    it("T29: unsafe reversal after negative-stock settlement is routed to MANUAL_REVIEW_REQUIRED with 422 ADJUSTMENT_REVIEW_REQUIRED and ZERO stock mutation", async () => {
        // 1. Milk 500 ml @20 -> sell 650 ml -> Q=-150 deficit
        await salesService.postManualSale(ownerTenant, "ks016-t29-sale", {
            externalReceiptNo: "T29-SALE-1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-06T09:30:00+07:00",
            items: [{ itemId: milkId, isNonStock: false, qtySold: "650", unitPrice: "50.00", discount: "0.00" }],
        });
        // 2. Receive Purchase 1000 ml @25 -> settles deficit!
        const draft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Milk T29",
            receivedAt: "2026-12-06T10:00:00+07:00",
            lines: [{ itemId: milkId, quantity: "1000", totalCost: "25000.00" }],
        });
        const receipt = await purchasesService.postReceipt(ownerTenant, BigInt(draft.id), "ks016-t29-pur");
        const settlementTxId = receipt.posting.inventoryTransactionId;
        const mvCountBefore = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        // 3. Request correction on the settlement purchase transaction -> automatically routed to MANUAL_REVIEW_REQUIRED
        const createdReq = await correctionsService.createRequest(ownerTenant, {
            originalTransactionId: settlementTxId,
            reason: "Ingin membatalkan pembelian yang sudah men-settle defisit",
        });
        expect(createdReq.isSafe).toBe(false);
        expect(createdReq.request.status).toBe("MANUAL_REVIEW_REQUIRED");
        expect(createdReq.blockingReasons).toContain("DOWNSTREAM_SETTLEMENT_EXISTS");
        // 4. Attempting to approve unsafe reversal throws 422 ADJUSTMENT_REVIEW_REQUIRED with ZERO mutation
        await expect(correctionsService.approveRequest(ownerTenant, BigInt(createdReq.request.id), "ks016-t29-approve-unsafe", { effectiveAt: "2026-12-06T10:30:00+07:00" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.ADJUSTMENT_REVIEW_REQUIRED, statusCode: 422 });
        const mvCountAfter = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        expect(mvCountAfter).toBe(mvCountBefore);
    });
    it("FR-ADJ-001..009, T36 & T40: safe reversal of erroneous WASTE_OUT restores stock via linked REVERSAL_IN, blocks STAFF approval, and reconciles ledger", async () => {
        const erroneousWaste = await wasteService.postWasteRecord(ownerTenant, "ks016-waste-err", {
            itemId: beansId,
            qty: "50",
            reason: "SPILL",
            notes: "Salah input jumlah tumpah",
            effectiveAt: "2026-12-06T11:00:00+07:00",
        });
        const origTxId = erroneousWaste.posting.inventoryTransactionId;
        const origMvId = erroneousWaste.posting.movements[0].id;
        // Balance dropped 480g -> 430g
        let beansBal = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId);
        expect(beansBal?.["currentQty"]).toBe("430.000000");
        // 1. Create correction request -> safe PENDING
        const req = await correctionsService.createRequest(ownerTenant, {
            originalTransactionId: origTxId,
            reason: "Koreksi input waste salah ketik",
        });
        expect(req.isSafe).toBe(true);
        expect(req.request.status).toBe("PENDING");
        // 2. T36: STAFF cannot approve correction
        await expect(correctionsService.approveRequest(staffTenant, BigInt(req.request.id), "ks016-staff-corr", { effectiveAt: "2026-12-06T11:10:00+07:00" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        // 3. OWNER approves -> appends REVERSAL_IN linked via reversal_of_id, original row untouched!
        const approved = await correctionsService.approveRequest(ownerTenant, BigInt(req.request.id), "ks016-owner-corr", { effectiveAt: "2026-12-06T11:10:00+07:00", approvalNotes: "Disetujui owner" });
        expect(approved.request.status).toBe("POSTED");
        expect(approved.posting.movements[0]?.movementType).toBe("REVERSAL_IN");
        const reversalRow = await migratorPrisma.stockMovement.findUniqueOrThrow({
            where: { id: BigInt(approved.posting.movements[0].id) },
        });
        expect(reversalRow.reversalOfId?.toString()).toBe(origMvId);
        // Beans restored to 480g and ledger reconciles 100%
        beansBal = (await inventoryQuery.listBalances(ownerTenant)).items.find((b) => b["itemId"] === beansId);
        expect(beansBal?.["currentQty"]).toBe("480.000000");
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(recon.isConsistent).toBe(true);
    });
});
//# sourceMappingURL=ks016-corrections.integration.spec.js.map