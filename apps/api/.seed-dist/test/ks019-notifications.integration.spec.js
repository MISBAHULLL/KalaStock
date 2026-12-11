"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const catalog_service_1 = require("../src/modules/catalog/catalog.service");
const inventory_domain_service_1 = require("../src/modules/inventory/inventory-domain.service");
const jobs_service_1 = require("../src/modules/notifications/jobs.service");
const notifications_service_1 = require("../src/modules/notifications/notifications.service");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const opening_balance_service_1 = require("../src/modules/purchasing/opening-balance.service");
const recipes_service_1 = require("../src/modules/recipes/recipes.service");
const sales_service_1 = require("../src/modules/sales/sales.service");
const cleanup_ledger_1 = require("./helpers/cleanup-ledger");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
class MockTelegramSender {
    mode = "SUCCESS";
    sentMessages = [];
    async sendMessage(input) {
        if (this.mode === "TIMEOUT") {
            throw new Error("Timeout contacting https://api.telegram.org/bot998877:SUPER_SECRET_BOT_TOKEN/sendMessage");
        }
        this.sentMessages.push(input);
        return { messageId: `msg-${this.sentMessages.length}` };
    }
}
describe("KS-019 Unit 2: Daily Digest Dedupe (T30), Telegram Bounded Retry & Zero Stock Impact (T31), Timezone Business Date (T41), RBAC (T36) & Secret Redaction (T42)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const catalogService = new catalog_service_1.CatalogService(prismaLike);
    const inventoryService = new inventory_domain_service_1.InventoryDomainService(prismaLike);
    const openingService = new opening_balance_service_1.OpeningBalanceService(prismaLike, inventoryService);
    const recipesService = new recipes_service_1.RecipesService(prismaLike);
    const salesService = new sales_service_1.SalesService(prismaLike, inventoryService, recipesService);
    const jobsService = new jobs_service_1.JobsService(prismaLike);
    const mockTelegram = new MockTelegramSender();
    const notificationsService = new notifications_service_1.NotificationsService(prismaLike, jobsService, mockTelegram);
    let userId;
    let ownerTenant;
    let staffTenant;
    let milkId;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const user = await migratorPrisma.user.create({
            data: { email: `ks019-notif-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
        });
        userId = user.id;
        const ws = await orgsService.createOrganization(userId, {
            name: "Kopi KS019 Digest",
            outletName: "Outlet Senopati",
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
            sku: "KS019-MILK",
            name: "Fresh Milk",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "ml",
        })).id;
        await openingService.postOpeningBalance(ownerTenant, `ks019-open-${suffix}`, {
            effectiveAt: "2026-12-07T07:00:00+07:00",
            lines: [{ itemId: milkId, quantity: "100", totalCost: "2000.00" }],
        });
        // Trigger negative stock + provisional sale so digest payload has real operational alerts!
        await salesService.postManualSale(ownerTenant, `ks019-sale-${suffix}`, {
            externalReceiptNo: "KS019-S1",
            sourceSystem: "MANUAL",
            soldAt: "2026-12-07T09:00:00+07:00",
            items: [{ itemId: milkId, isNonStock: false, qtySold: "150", unitPrice: "50.00", discount: "0.00" }],
        });
    });
    afterAll(async () => {
        const orgId = ownerTenant.organizationId;
        await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.job.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.notificationDelivery.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.notificationPreference.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.notification.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.negativeStockDeficit.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.stockAnomaly.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
        await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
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
    it("T36: blocks STAFF from changing notification preferences while allowing OWNER opt-in Telegram", async () => {
        await expect(notificationsService.updatePreferences(staffTenant, {
            enabled: true,
            digestTime: "08:00",
            channels: { inApp: true, telegram: { enabled: true, chatId: "123456789" } },
        })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, statusCode: 403 });
        const saved = await notificationsService.updatePreferences(ownerTenant, {
            enabled: true,
            digestTime: "08:30",
            channels: { inApp: true, telegram: { enabled: true, chatId: "987654321" } },
        });
        expect(saved.enabled).toBe(true);
        expect(saved.digestTime).toBe("08:30");
        expect(saved.channels.telegram?.enabled).toBe(true);
        expect(saved.channels.telegram?.chatId).toBe("987654321");
    });
    it("T30 & T41: duplicate daily digest timer creates ONE notification for outlet timezone businessDate and delivers via Telegram", async () => {
        mockTelegram.mode = "SUCCESS";
        // 2026-12-07T18:00:00Z is 2026-12-08 01:00 Asia/Jakarta!
        const triggerInstant = new Date("2026-12-07T18:00:00Z");
        const run1 = await notificationsService.generateDailyDigest(ownerTenant, triggerInstant);
        const run2 = await notificationsService.generateDailyDigest(ownerTenant, new Date("2026-12-07T18:05:00Z"));
        expect(run1.created).toBe(true);
        expect(run1.businessDate).toBe("2026-12-08");
        expect(run1.notification.payload.negativeStockCount).toBe(1);
        expect(run1.notification.payload.openAnomalyCount).toBe(1);
        expect(run1.notification.payload.provisionalSalesCount).toBe(1);
        expect(run1.telegramJobId).not.toBeNull();
        // Duplicate timer on same local date creates NO second digest!
        expect(run2.created).toBe(false);
        expect(run2.notification.id).toBe(run1.notification.id);
        expect(run2.telegramJobId).toBeNull();
        // Process Telegram delivery job -> succeeds and records SENT
        const workerRes = await notificationsService.processPendingTelegramDeliveries(ownerTenant.organizationId, "tg-worker-1", triggerInstant);
        expect(workerRes).toEqual({ processed: 1, sent: 1, retried: 0, deadLettered: 0 });
        expect(mockTelegram.sentMessages).toHaveLength(1);
        expect(mockTelegram.sentMessages[0]?.chatId).toBe("987654321");
        expect(mockTelegram.sentMessages[0]?.text).toContain("Outlet Senopati (2026-12-08)");
        expect(mockTelegram.sentMessages[0]?.text).toContain("Stok negatif: 1 item");
        const history = await notificationsService.listNotifications(staffTenant);
        expect(history.items).toHaveLength(1);
        const tgDelivery = history.items[0]?.deliveries.find((d) => d.channel === "TELEGRAM");
        expect(tgDelivery?.status).toBe("SENT");
    });
    it("T31 & T42: Telegram failure executes bounded retry, redacts bot token from lastError, and leaves inventory untouched", async () => {
        mockTelegram.mode = "TIMEOUT";
        const mvCountBefore = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        // Trigger next day's digest (2026-12-09 Asia/Jakarta)
        const day2 = new Date("2026-12-09T01:30:00Z");
        const digestDay2 = await notificationsService.generateDailyDigest(ownerTenant, day2);
        expect(digestDay2.created).toBe(true);
        expect(digestDay2.businessDate).toBe("2026-12-09");
        // Attempt 1 fails -> retried (30s backoff)
        const w1 = await notificationsService.processPendingTelegramDeliveries(ownerTenant.organizationId, "tg-worker-fail", day2, 2, 30_000);
        expect(w1).toEqual({ processed: 1, sent: 0, retried: 1, deadLettered: 0 });
        // Attempt 2 at +30s fails -> reaches maxAttempts=2 -> DEAD_LETTER + delivery FAILED!
        const w2 = await notificationsService.processPendingTelegramDeliveries(ownerTenant.organizationId, "tg-worker-fail", new Date(day2.getTime() + 30_000), 2, 30_000);
        expect(w2).toEqual({ processed: 1, sent: 0, retried: 0, deadLettered: 1 });
        // Verify delivery error logged WITHOUT leaking Telegram bot token (T42)
        const history = await notificationsService.listNotifications(ownerTenant);
        const day2Notif = history.items.find((n) => n.businessDate === "2026-12-09");
        const tgDelivery = day2Notif?.deliveries.find((d) => d.channel === "TELEGRAM");
        expect(tgDelivery?.status).toBe("FAILED");
        expect(tgDelivery?.attemptCount).toBe(2);
        expect(tgDelivery?.lastError).toContain("bot[REDACTED]");
        expect(tgDelivery?.lastError).not.toContain("SUPER_SECRET_BOT_TOKEN");
        // Inventory remains 100% untouched despite external provider outage (T31)
        const mvCountAfter = await migratorPrisma.stockMovement.count({
            where: { organizationId: ownerTenant.organizationId },
        });
        expect(mvCountAfter).toBe(mvCountBefore);
    });
});
//# sourceMappingURL=ks019-notifications.integration.spec.js.map