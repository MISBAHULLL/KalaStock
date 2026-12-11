"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const permissions_1 = require("../src/common/auth/permissions");
const auth_service_1 = require("../src/modules/auth/auth.service");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const imports_service_1 = require("../src/modules/imports/imports.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const inventory_query_service_1 = require("../src/modules/inventory/inventory-query.service");
const jobs_service_1 = require("../src/modules/notifications/jobs.service");
const notifications_service_1 = require("../src/modules/notifications/notifications.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const production_service_1 = require("../src/modules/production/production.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const purchases_service_1 = require("../src/modules/purchasing/purchases.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const waste_service_1 = require("../src/modules/reconciliation/waste.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const team_service_1 = require("../src/modules/team/team.service");
const demo_seed_summary_1 = require("./demo-seed-summary");
const DEMO_OWNER_EMAIL = "owner@kopikala.demo";
const DEMO_MANAGER_EMAIL = "manager@kopikala.demo";
const DEMO_STAFF_EMAIL = "staff@kopikala.demo";
const DEMO_PASSWORD = "DemoPassword123!";
const databaseUrl = process.env["DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_dev?schema=public";
async function seedDemo() {
    const prisma = new client_1.PrismaClient({ datasources: { db: { url: databaseUrl } } });
    const prismaLike = prisma;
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
    const importsService = new imports_service_1.ImportsService(prismaLike, salesService);
    const wasteService = new waste_service_1.WasteService(prismaLike, inventoryService, recipesService);
    const jobsService = new jobs_service_1.JobsService(prismaLike);
    const notificationsService = new notifications_service_1.NotificationsService(prismaLike, jobsService);
    const teamService = new team_service_1.TeamService(prismaLike);
    try {
        const existingOwner = await prisma.user.findFirst({
            where: { email: DEMO_OWNER_EMAIL },
            select: { id: true },
        });
        if (existingOwner) {
            console.log(`Demo tenant (${DEMO_OWNER_EMAIL}) sudah tersedia di database. Login langsung di http://localhost:3000/login dengan password ${DEMO_PASSWORD}.`);
            return;
        }
        // 1. Register demo owner & create Kopi Kala Kemang workspace
        const registered = await authService.register({
            email: DEMO_OWNER_EMAIL,
            password: DEMO_PASSWORD,
        });
        const ownerUserId = BigInt(registered.user.id);
        const workspace = await orgsService.createOrganization(ownerUserId, {
            name: "Kopi Kala Kemang",
            outletName: "Outlet Utama Kemang",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        const ownerTenant = {
            userId: ownerUserId,
            organizationId: BigInt(workspace.organizationId),
            outletId: BigInt(workspace.outletId),
            role: permissions_1.ORG_ROLES.OWNER,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.OWNER),
        };
        // 2. Invite granular V1 team roles (Manager & Sales Staff)
        await teamService.inviteMember(ownerTenant, {
            email: DEMO_MANAGER_EMAIL,
            role: "MANAGER",
        });
        await teamService.inviteMember(ownerTenant, {
            email: DEMO_STAFF_EMAIL,
            role: "SALES_STAFF",
        });
        // 3. Seed realistic specialty coffee catalog & unit conversions
        const beans = await catalogService.createItem(ownerTenant, {
            sku: "RAW-BEANS-ARA",
            name: "Arabica House Blend Beans",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        });
        const milk = await catalogService.createItem(ownerTenant, {
            sku: "RAW-MILK-FC",
            name: "Susu Full Cream UHT",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        const sugar = await catalogService.createItem(ownerTenant, {
            sku: "RAW-SUGAR-CANE",
            name: "Gula Tebu Premium",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
        });
        const syrup = await catalogService.createItem(ownerTenant, {
            sku: "SEMI-SYRUP-VAN",
            name: "House Vanilla Syrup",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        });
        const espresso = await catalogService.createItem(ownerTenant, {
            sku: "SEMI-ESP-SHOT",
            name: "Double Espresso Shot",
            itemType: "SEMI_FINISHED",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
        });
        const icedLatte = await catalogService.createItem(ownerTenant, {
            sku: "MENU-ICED-VLATTE",
            name: "Iced Vanilla Latte",
            itemType: "FINISHED_GOOD",
            fulfillmentMode: "MAKE_TO_ORDER",
            baseUnit: "pcs",
            sellingPrice: "32000.00",
        });
        const milkCarton = await catalogService.createUnitConversion(ownerTenant, BigInt(milk.id), {
            unitName: "karton-12L",
            toBaseMultiplier: "12000",
        });
        // 4. Opening balance + supplier purchase (with carton conversion)
        await openingService.postOpeningBalance(ownerTenant, "demo-seed-opening", {
            effectiveAt: "2026-12-08T07:00:00+07:00",
            lines: [
                { itemId: beans.id, quantity: "2000", totalCost: "440000.00" }, // @220/g
                { itemId: milk.id, quantity: "3000", totalCost: "57000.00" }, // @19/ml
                { itemId: sugar.id, quantity: "2000", totalCost: "36000.00" }, // @18/g
            ],
        });
        const purDraft = await purchasesService.createDraft(ownerTenant, {
            supplierName: "PT Dairy Nusantara",
            invoiceNo: "INV-DEMO-001",
            receivedAt: "2026-12-08T08:00:00+07:00",
            lines: [
                {
                    itemId: milk.id,
                    quantity: "2",
                    unitConversionId: milkCarton.id, // 24,000 ml
                    totalCost: "456000.00", // @19/ml
                },
            ],
        });
        await purchasesService.postReceipt(ownerTenant, BigInt(purDraft.id), "demo-seed-purchase-1");
        // 5. Publish nested recipes & produce Vanilla Syrup batch
        const syrupDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: syrup.id,
            yieldQty: "1000",
            ingredients: [{ componentItemId: sugar.id, netQty: "600", wastePct: "0" }],
        });
        const syrupRecipe = await recipesService.publishRecipe(ownerTenant, BigInt(syrupDraft.id), {
            effectiveFrom: "2026-12-08T08:15:00+07:00",
        });
        const espDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: espresso.id,
            yieldQty: "1",
            ingredients: [{ componentItemId: beans.id, netQty: "18", wastePct: "0" }],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(espDraft.id), {
            effectiveFrom: "2026-12-08T08:15:00+07:00",
        });
        const latteDraft = await recipesService.createDraft(ownerTenant, {
            outputItemId: icedLatte.id,
            yieldQty: "1",
            ingredients: [
                { componentItemId: espresso.id, netQty: "1", wastePct: "0" },
                { componentItemId: milk.id, netQty: "180", wastePct: "0" },
                { componentItemId: syrup.id, netQty: "25", wastePct: "0" },
            ],
        });
        await recipesService.publishRecipe(ownerTenant, BigInt(latteDraft.id), {
            effectiveFrom: "2026-12-08T08:15:00+07:00",
        });
        const prodDraft = await productionService.createDraft(ownerTenant, {
            recipeId: syrupRecipe.id,
            expectedYieldQty: "1000",
            producedAt: "2026-12-08T09:00:00+07:00",
        });
        await productionService.postBatch(ownerTenant, BigInt(prodDraft.id), "demo-seed-prod-1", {
            actualYieldQty: "960",
        });
        // 6. Manual sales + POS CSV import + small operational waste + daily digest
        await salesService.postManualSale(ownerTenant, "demo-seed-sale-1", {
            externalReceiptNo: "DEMO-POS-1001",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-08T10:30:00+07:00",
            items: [
                {
                    itemId: icedLatte.id,
                    isNonStock: false,
                    qtySold: "12",
                    unitPrice: "32000.00",
                    discount: "0.00",
                },
            ],
        });
        await importsService.upsertPosMenuMapping(ownerTenant, {
            sourceSystem: "POS_CSV",
            externalItemKey: "Iced Vanilla Latte",
            variantKey: "Regular",
            itemId: icedLatte.id,
            isNonStock: false,
            qtyMultiplier: "1.000000",
        });
        const batch = await importsService.stageCsvImport(ownerTenant, {
            sourceSystem: "POS_CSV",
            csvContent: [
                "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
                "DEMO-CSV-2001,2026-12-08T13:15:00+07:00,Iced Vanilla Latte,Regular,8,32000.00,0.00",
                "DEMO-CSV-2002,2026-12-08T15:40:00+07:00,Iced Vanilla Latte,Regular,6,32000.00,0.00",
            ].join("\n"),
        });
        await importsService.processImportBatch(ownerTenant, BigInt(batch.id));
        await wasteService.postWasteRecord(ownerTenant, "demo-seed-waste-1", {
            itemId: beans.id,
            qty: "36",
            reason: "SPILL",
            notes: "Kalibrasi dial-in espresso pagi",
            effectiveAt: "2026-12-08T16:00:00+07:00",
        });
        await notificationsService.generateDailyDigest(ownerTenant, new Date("2026-12-08T18:00:00+07:00"));
        const recon = await inventoryQuery.reconcileOutletLedger(ownerTenant);
        console.log((0, demo_seed_summary_1.formatDemoSeedSummary)({
            organizationName: "Kopi Kala Kemang",
            organizationId: workspace.organizationId,
            outletName: "Outlet Utama Kemang",
            outletId: workspace.outletId,
            ownerEmail: DEMO_OWNER_EMAIL,
            demoPassword: DEMO_PASSWORD,
            seededItemsCount: 6,
            ledgerConsistent: recon.isConsistent,
        }));
    }
    finally {
        await prisma.$disconnect();
    }
}
void seedDemo();
//# sourceMappingURL=seed-demo.js.map