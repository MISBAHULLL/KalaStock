"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const anomalies_service_1 = require("../src/modules/anomalies/anomalies.service");
const auth_service_1 = require("../src/modules/auth/auth.service");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const corrections_service_1 = require("../src/modules/corrections/corrections.service");
const sales_refunds_service_1 = require("../src/modules/corrections/sales-refunds.service");
const imports_service_1 = require("../src/modules/imports/imports.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const production_service_1 = require("../src/modules/production/production.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const stock_counts_service_1 = require("../src/modules/reconciliation/stock-counts.service");
const waste_service_1 = require("../src/modules/reconciliation/waste.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const golden_path_fixture_1 = require("./helpers/golden-path-fixture");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-017 Unit 3: Release 0.3 End-to-End Golden Path (Register -> Onboarding -> Opening -> Purchase -> Recipe/Costing -> Production -> Manual & CSV Sales -> Negative Stock & Settlement -> Waste/Opname/Refund/Correction -> Ledger Reconciliation)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const authService = new auth_service_1.AuthService(prismaLike);
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const inventoryQuery = new inventory_query_service_1.InventoryQueryService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const purchasesService = new purchases_service_1.PurchasesService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const productionService = new production_service_1.ProductionService(prismaLike, inventoryService, recipesService);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const anomaliesService = new anomalies_service_1.AnomaliesService(prismaLike);
    const importsService = new imports_service_1.ImportsService(prismaLike, salesService);
    const wasteService = new waste_service_1.WasteService(prismaLike, inventoryService, recipesService);
    const stockCountsService = new stock_counts_service_1.StockCountsService(prismaLike, inventoryService);
    const refundsService = new sales_refunds_service_1.SalesRefundsService(prismaLike);
    const correctionsService = new corrections_service_1.CorrectionsService(prismaLike, inventoryService);
    let registeredUserId = null;
    let createdOrgId = null;
    afterAll(async () => {
        if (createdOrgId !== null) {
            const orgId = createdOrgId;
            await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.correctionRequest.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.salesRefund.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.costAdjustment.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.negativeStockSettlement.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.stockCountItem.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.stockCount.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.wasteRecord.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.importRow.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.importBatch.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.posMenuMapping.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.recipeResolutionTrace.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.productionBatchInput.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.productionBatch.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.purchaseItem.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.purchase.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.recipeIngredient.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.recipe.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.itemUnitConversion.deleteMany({ where: { organizationId: orgId } });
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
        }
        if (registeredUserId !== null) {
            await migratorPrisma.session.deleteMany({ where: { userId: registeredUserId } });
            await migratorPrisma.user.deleteMany({ where: { id: registeredUserId } });
        }
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("executes the complete F&B operational Golden Path and reconciles 100% against the independent expected fixture", async () => {
        const suffix = Date.now().toString();
        // =========================================================================
        // 1. Register & Onboarding (KS-004, KS-005)
        // =========================================================================
        const registered = await authService.register({
            email: `golden-${suffix}@kalastock.test`,
            password: "GoldenPathPassword123!",
        });
        registeredUserId = BigInt(registered.user.id);
        expect(registered.rawSessionToken.length).toBeGreaterThan(20);
        const workspace = await orgsService.createOrganization(registeredUserId, {
            name: "Kopi Kala Golden Path",
            outletName: "Outlet Flagship Kemang",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        createdOrgId = BigInt(workspace.organizationId);
        const ownerTenant = {
            userId: registeredUserId,
            organizationId: createdOrgId,
            outletId: BigInt(workspace.outletId),
            role: "OWNER",
            permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
        };
        const staffTenant = {
            userId: registeredUserId,
            organizationId: createdOrgId,
            outletId: BigInt(workspace.outletId),
            role: "STAFF",
            permissions: (0, permissions_1.getPermissionsForRole)("STAFF"),
        };
        // =========================================================================
        // 2. Catalog & Unit Conversion Setup (KS-005, T03)
        // =========================================================================
        const beans = await catalogService.createItem(ownerTenant, {
            sku: "GP-BEANS",
            name: "House Blend Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        });
        const milk = await catalogService.createItem(ownerTenant, {
            sku: "GP-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        const sugar = await catalogService.createItem(ownerTenant, {
            sku: "GP-SUGAR",
            name: "Cane Sugar",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        });
        const syrup = await catalogService.createItem(ownerTenant, {
            sku: "GP-SYRUP",
            name: "House Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        const espresso = await catalogService.createItem(ownerTenant, {
            sku: "GP-ESPRESSO",
            name: "Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        });
        const icedVanillaLatte = await catalogService.createItem(ownerTenant, {
            sku: "GP-LATTE",
            name: "Iced Vanilla Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "28000.00",
        });
        const beansPackConv = await catalogService.createUnitConversion(ownerTenant, BigInt(beans.id), { unitName: "pack-500g", toBaseMultiplier: "500" });
        // =========================================================================
        // 3. Opening Balance (KS-007)
        // =========================================================================
        await openingService.postOpeningBalance(ownerTenant, `gp-open-${suffix}`, {
            effectiveAt: "2026-12-07T07:00:00+07:00",
            lines: [
                { itemId: beans.id, quantity: "500", totalCost: "100000.00" }, // @200/g
                { itemId: milk.id, quantity: "500", totalCost: "10000.00" }, // @20/ml
                { itemId: sugar.id, quantity: "1000", totalCost: "20000.00" }, // @20/g
            ],
        });
        // =========================================================================
        // 4. Purchasing with Unit Conversion (KS-007, T03, T04)
        //    Buy 1 pack (500g) Beans @ Rp120,000 => 1000g, V=220,000, WMA=220/g
        // =========================================================================
        const beansPurchaseDraft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Roastery Nusantara",
            invoiceNo: "INV-GP-001",
            receivedAt: "2026-12-07T07:30:00+07:00",
            lines: [
                {
                    itemId: beans.id,
                    quantity: "1",
                    unitConversionId: beansPackConv.id,
                    totalCost: "120000.00",
                },
            ],
        });
        await purchasesService.postReceipt(ownerTenant, BigInt(beansPurchaseDraft.id), `gp-pur-beans-${suffix}`);
        // =========================================================================
        // 5. Publish Nested Recipes (KS-009, T08 STOCKED boundary vs MTO)
        // =========================================================================
        const syrupDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: syrup.id,
            yieldQty: "1000",
            ingredients: [{ componentItemId: sugar.id, netQty: "500", wastePct: "0" }],
        });
        const syrupRecipe = await recipesService.publishRecipe(ownerTenant, BigInt(syrupDraft.id), {
            effectiveFrom: "2026-12-07T08:00:00+07:00",
        });
        const espressoDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: espresso.id,
            yieldQty: "1",
            ingredients: [{ componentItemId: beans.id, netQty: "20", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espressoDraft.id), {
            effectiveFrom: "2026-12-07T08:00:00+07:00",
        });
        const latteDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: icedVanillaLatte.id,
            yieldQty: "1",
            ingredients: [
                { componentItemId: espresso.id, netQty: "1", wastePct: "0" }, // MTO -> expands to 20g beans
                { componentItemId: milk.id, netQty: "200", wastePct: "0" }, // STOCKED
                { componentItemId: syrup.id, netQty: "25", wastePct: "0" }, // STOCKED boundary (does NOT expand sugar!)
            ],
        });
        const latteRecipe = await recipesService.publishRecipe(ownerTenant, BigInt(latteDraft.id), {
            effectiveFrom: "2026-12-07T08:00:00+07:00",
        });
        // =========================================================================
        // 6. Production Batch for House Vanilla Syrup (KS-011, T09)
        //    500g Sugar @20 = Rp10,000 => 1,000ml Syrup @10/ml
        // =========================================================================
        const prodDraft = await productionService.createDraft(ownerTenant, {
            recipeId: syrupRecipe.id,
            expectedYieldQty: "1000",
            producedAt: "2026-12-07T09:00:00+07:00",
        });
        const prodPosted = await productionService.postBatch(ownerTenant, BigInt(prodDraft.id), `gp-prod-syrup-${suffix}`, { actualYieldQty: "1000" });
        expect(prodPosted.outcome).toBe("PRODUCED");
        expect(prodPosted.outputUnitCost).toBe("10.0000000000");
        // Read-only Recipe Costing check (KS-010, T08, T32, T36, T38)
        const mvBeforeCosting = await migratorPrisma.stockMovement.count({
            where: { organizationId: createdOrgId },
        });
        const costEst = await recipesService.estimateRecipeCost(ownerTenant, BigInt(latteRecipe.id), new Date("2026-12-07T09:05:00+07:00"));
        expect(costEst.readOnly).toBe(true);
        expect(costEst.costCompleteness).toBe("COMPLETE_ACTUAL");
        expect(costEst.unitCostDisplay).toBe("8650.00"); // 4400 + 4000 + 250
        expect(costEst.margin.marginStatus).toBe("ACTUAL");
        expect(costEst.margin.ingredientMargin).toBe("19350.00"); // 28000 - 8650
        await expect(recipesService.estimateRecipeCost(staffTenant, BigInt(latteRecipe.id), new Date("2026-12-07T09:05:00+07:00"))).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        const mvAfterCosting = await migratorPrisma.stockMovement.count({
            where: { organizationId: createdOrgId },
        });
        expect(mvAfterCosting).toBe(mvBeforeCosting);
        // =========================================================================
        // 7. Manual Sale #1 (KS-012, T08) — 2x Iced Vanilla Latte
        //    Consumes 40g Beans, 400ml Milk, 50ml Syrup (Sugar untouched!)
        // =========================================================================
        const manualSale = await salesService.postManualSale(ownerTenant, `gp-sale-man-${suffix}`, {
            externalReceiptNo: "GP-MAN-001",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-07T10:00:00+07:00",
            items: [
                {
                    itemId: icedVanillaLatte.id,
                    isNonStock: false,
                    qtySold: "2",
                    unitPrice: "28000.00",
                    discount: "0.00",
                },
            ],
        });
        expect(manualSale.order.netRevenue).toBe("56000.00");
        expect(manualSale.order.originalCogs).toBe("17300.000000");
        expect(manualSale.order.costingStatus).toBe("FINAL");
        // =========================================================================
        // 8. POS CSV Import (KS-014 + KS-012, T11, T45) — Triggers Negative Stock on Milk
        //    1x Iced Vanilla Latte (200ml milk needed, only 100ml on hand -> -100ml deficit!)
        //    + 1x Packaging Fee (non-stock, 0 stock mutation)
        // =========================================================================
        await importsService.upsertPosMenuMapping(ownerTenant, {
            sourceSystem: "POS_CSV",
            externalItemKey: "Iced Vanilla Latte",
            variantKey: "Regular",
            itemId: icedVanillaLatte.id,
            isNonStock: false,
            qtyMultiplier: "1.000000",
        });
        await importsService.upsertPosMenuMapping(ownerTenant, {
            sourceSystem: "POS_CSV",
            externalItemKey: "Packaging Fee",
            variantKey: "",
            itemId: null,
            isNonStock: true,
            qtyMultiplier: "1.000000",
        });
        const csvBatch = await importsService.stageCsvImport(ownerTenant, {
            sourceSystem: "POS_CSV",
            csvContent: [
                "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
                "GP-CSV-001,2026-12-07T10:30:00+07:00,Iced Vanilla Latte,Regular,1,28000.00,0.00",
                "GP-CSV-001,2026-12-07T10:30:00+07:00,Packaging Fee,,1,2000.00,0.00",
            ].join("\n"),
        });
        const processedCsv = await importsService.processImportBatch(ownerTenant, BigInt(csvBatch.id));
        expect(processedCsv.status).toBe("COMPLETED");
        expect(processedCsv.result.postedReceipts).toBe(1);
        const openAnomalies = await anomaliesService.listAnomalies(ownerTenant, {
            investigationStatus: "OPEN",
        });
        expect(openAnomalies).toHaveLength(1);
        expect(openAnomalies[0]?.itemSku).toBe("GP-MILK");
        expect(openAnomalies[0]?.deficitStatus).toBe("OPEN");
        expect(openAnomalies[0]?.costStatus).toBe("PROVISIONAL");
        // Capture originalCogs of GP-CSV-001 before settlement (must never be overwritten — T24)
        const csvOrderBefore = await migratorPrisma.salesOrder.findFirstOrThrow({
            where: { organizationId: createdOrgId, externalReceiptNo: "GP-CSV-001" },
        });
        expect(csvOrderBefore.originalCogs?.toFixed(6)).toBe("8650.000000");
        // =========================================================================
        // 9. Missing Supplier Receipt Settlement + Anomaly Resolution (KS-013, T14, T24)
        //    Receive 1,000ml Milk @ Rp25/ml (Rp25,000) -> settles -100ml deficit (+Rp500 cost adjustment)
        //    Final Milk: +900ml, V=Rp22,500, WMA=25/ml
        // =========================================================================
        const milkSettlementDraft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Dairy Segar",
            invoiceNo: "INV-GP-MILK-002",
            receivedAt: "2026-12-07T11:00:00+07:00",
            lines: [{ itemId: milk.id, quantity: "1000", totalCost: "25000.00" }],
        });
        const milkSettlementPosted = await purchasesService.postReceipt(ownerTenant, BigInt(milkSettlementDraft.id), `gp-pur-milk-settle-${suffix}`);
        const settlementTxId = milkSettlementPosted.posting.inventoryTransactionId;
        // T24: Original CSV sale snapshot remains immutable
        const csvOrderAfter = await migratorPrisma.salesOrder.findUniqueOrThrow({
            where: { id: csvOrderBefore.id },
        });
        expect(csvOrderAfter.originalCogs?.toFixed(6)).toBe("8650.000000");
        // Separate cost_adjustment = +500.000000
        const costAdjustments = await migratorPrisma.costAdjustment.findMany({
            where: { organizationId: createdOrgId },
        });
        expect(costAdjustments).toHaveLength(1);
        expect(costAdjustments[0]?.amount.toFixed(6)).toBe("500.000000");
        // Resolve anomaly investigation workflow (OPEN -> INVESTIGATING -> RESOLVED)
        const anomalyId = BigInt(openAnomalies[0].id);
        await anomaliesService.investigateAnomaly(ownerTenant, anomalyId, {
            investigationStatus: "INVESTIGATING",
            reason: "Mengecek nota pengiriman susu pagi",
        });
        const resolvedAnomaly = await anomaliesService.investigateAnomaly(ownerTenant, anomalyId, {
            investigationStatus: "RESOLVED",
            reason: "Nota supplier telat diinput; sudah dilunasi oleh INV-GP-MILK-002",
        });
        expect(resolvedAnomaly.investigationStatus).toBe("RESOLVED");
        expect(resolvedAnomaly.deficitStatus).toBe("SETTLED");
        expect(resolvedAnomaly.costStatus).toBe("FINAL");
        // =========================================================================
        // 10. Waste, Safe Reversal, Stock Opname, Refund & Unsafe Reversal Guard (KS-015, KS-016)
        // =========================================================================
        // 10a. Real Waste: 10g Beans SPILL (940g -> 930g)
        await wasteService.postWasteRecord(ownerTenant, `gp-waste-real-${suffix}`, {
            itemId: beans.id,
            qty: "10",
            reason: "SPILL",
            notes: "Tumpah saat kalibrasi grinder",
            effectiveAt: "2026-12-07T12:00:00+07:00",
        });
        // 10b. Erroneous Waste: 20g Beans (930g -> 910g), then safely reversed via REVERSAL_IN (910g -> 930g)
        const erroneousWaste = await wasteService.postWasteRecord(ownerTenant, `gp-waste-err-${suffix}`, {
            itemId: beans.id,
            qty: "20",
            reason: "SPILL",
            notes: "Salah ketik ganda",
            effectiveAt: "2026-12-07T12:05:00+07:00",
        });
        const safeCorrReq = await correctionsService.createRequest(ownerTenant, {
            originalTransactionId: erroneousWaste.posting.inventoryTransactionId,
            reason: "Membatalkan input waste ganda",
        });
        expect(safeCorrReq.isSafe).toBe(true);
        const safeCorrPosted = await correctionsService.approveRequest(ownerTenant, BigInt(safeCorrReq.request.id), `gp-corr-safe-${suffix}`, { effectiveAt: "2026-12-07T12:10:00+07:00", approvalNotes: "Disetujui owner" });
        expect(safeCorrPosted.request.status).toBe("POSTED");
        // 10c. Stock Opname on Beans: baseline 930g -> physical 925g (-5g COUNT_ADJUSTMENT_OUT -> 925g)
        const opnameSession = await stockCountsService.createSession(ownerTenant, {
            itemIds: [beans.id],
        });
        expect(opnameSession.items[0]?.baselineQty).toBe("930.000000");
        await stockCountsService.submitCounts(ownerTenant, BigInt(opnameSession.id), {
            items: [{ itemId: beans.id, physicalQty: "925", reason: "Susut alami harian 5g" }],
        });
        const opnameApproved = await stockCountsService.approveAndPost(ownerTenant, BigInt(opnameSession.id), `gp-opname-${suffix}`, { effectiveAt: "2026-12-07T12:30:00+07:00", reason: "Opname tutup shift siang" });
        expect(opnameApproved.session.status).toBe("POSTED");
        // 10d. T28 Revenue-only Refund on Manual Sale (zero inventory return!)
        const mvBeforeRefund = await migratorPrisma.stockMovement.count({
            where: { organizationId: createdOrgId },
        });
        const refund = await refundsService.postRefund(ownerTenant, BigInt(manualSale.order.id), {
            amount: "10000.00",
            reason: "Kompensasi keterlambatan penyajian",
        });
        expect(refund.inventoryReturned).toBe(false);
        expect(refund.effectiveNetRevenueAfterRefunds).toBe("46000.00");
        expect(await migratorPrisma.stockMovement.count({ where: { organizationId: createdOrgId } })).toBe(mvBeforeRefund);
        // 10e. T29 Unsafe Reversal on Milk Settlement Purchase -> blocked 422 ADJUSTMENT_REVIEW_REQUIRED
        const unsafeCorrReq = await correctionsService.createRequest(ownerTenant, {
            originalTransactionId: settlementTxId,
            reason: "Coba batalkan pembelian yang sudah men-settle defisit",
        });
        expect(unsafeCorrReq.isSafe).toBe(false);
        expect(unsafeCorrReq.request.status).toBe("MANUAL_REVIEW_REQUIRED");
        await expect(correctionsService.approveRequest(ownerTenant, BigInt(unsafeCorrReq.request.id), `gp-corr-unsafe-${suffix}`, { effectiveAt: "2026-12-07T12:45:00+07:00" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.ADJUSTMENT_REVIEW_REQUIRED, statusCode: 422 });
        // =========================================================================
        // 11. Final Reconciliation & Independent Expected Fixture Verification (T40, KS-017 Exit Gate)
        // =========================================================================
        const reconciliation = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        expect(reconciliation.isConsistent).toBe(true);
        expect(reconciliation.checkedItems).toBe(4);
        expect(reconciliation.discrepancies).toEqual([]);
        // STAFF receives redacted cost fields (T36)
        const staffBalances = await inventoryQuery.listBalances(staffTenant);
        expect(staffBalances.items[0]?.["signedBookValue"]).toBeUndefined();
        expect(staffBalances.items[0]?.["avgUnitCost"]).toBeUndefined();
        // OWNER balances must match the independent expected fixture 100% down to the last decimal
        const ownerBalances = await inventoryQuery.listBalances(ownerTenant);
        const discrepancies = (0, golden_path_fixture_1.findGoldenPathBalanceDiscrepancies)(ownerBalances.items, golden_path_fixture_1.GOLDEN_PATH_EXPECTED_BALANCES);
        expect(discrepancies).toEqual([]);
    });
});
//# sourceMappingURL=ks017-golden-path.integration.spec.js.map