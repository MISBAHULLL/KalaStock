"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = exports.JOB_TYPE_TELEGRAM_DELIVERY = exports.NOTIFICATION_TYPE_DAILY_DIGEST = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const digest_formatter_1 = require("./digest-formatter");
const jobs_service_1 = require("./jobs.service");
const notifications_helpers_1 = require("./notifications.helpers");
const telegram_sender_port_1 = require("./telegram-sender.port");
exports.NOTIFICATION_TYPE_DAILY_DIGEST = "DAILY_DIGEST";
exports.JOB_TYPE_TELEGRAM_DELIVERY = "TELEGRAM_DELIVERY";
function parseChannelsJson(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return { inApp: true, telegram: { enabled: false, chatId: null } };
    }
    const obj = raw;
    const inApp = typeof obj["inApp"] === "boolean" ? obj["inApp"] : true;
    const tgRaw = obj["telegram"];
    if (tgRaw && typeof tgRaw === "object" && !Array.isArray(tgRaw)) {
        const tg = tgRaw;
        return {
            inApp,
            telegram: {
                enabled: tg["enabled"] === true,
                chatId: typeof tg["chatId"] === "string" ? tg["chatId"] : null,
            },
        };
    }
    return { inApp, telegram: { enabled: false, chatId: null } };
}
function timeStringToDate(hhmm) {
    return new Date(`1970-01-01T${hhmm}:00.000Z`);
}
function dateToTimeString(d) {
    return d.toISOString().slice(11, 16);
}
let NotificationsService = class NotificationsService {
    prisma;
    jobsService;
    telegramSender;
    constructor(prisma, jobsService, telegramSender) {
        this.prisma = prisma;
        this.jobsService = jobsService;
        this.telegramSender = telegramSender ?? new telegram_sender_port_1.HttpTelegramSender();
    }
    async getPreferences(tenant) {
        const pref = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.notificationPreference.findUnique({
            where: { outletId: tenant.outletId },
        }));
        if (!pref) {
            return {
                outletId: tenant.outletId.toString(),
                enabled: true,
                digestTime: "08:00",
                channels: { inApp: true, telegram: { enabled: false, chatId: null } },
            };
        }
        return {
            outletId: pref.outletId.toString(),
            enabled: pref.enabled,
            digestTime: dateToTimeString(pref.digestTime),
            channels: parseChannelsJson(pref.channels),
        };
    }
    async updatePreferences(tenant, input) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.SETTINGS_WRITE)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin settings.write diperlukan untuk mengubah preferensi notifikasi.");
        }
        if (input.channels.telegram?.enabled && !input.channels.telegram.chatId) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "chatId Telegram wajib diisi saat kanal Telegram diaktifkan.");
        }
        const normalizedChannels = {
            inApp: input.channels.inApp,
            telegram: {
                enabled: input.channels.telegram?.enabled ?? false,
                chatId: input.channels.telegram?.chatId ?? null,
            },
        };
        const saved = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const existing = await tx.notificationPreference.findUnique({
                where: { outletId: tenant.outletId },
            });
            const nextRow = existing
                ? await tx.notificationPreference.update({
                    where: { id: existing.id },
                    data: {
                        enabled: input.enabled,
                        digestTime: timeStringToDate(input.digestTime),
                        channels: normalizedChannels,
                    },
                })
                : await tx.notificationPreference.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        enabled: input.enabled,
                        digestTime: timeStringToDate(input.digestTime),
                        channels: normalizedChannels,
                    },
                });
            await tx.auditLog.create({
                data: {
                    organizationId: tenant.organizationId,
                    outletId: tenant.outletId,
                    actorId: tenant.userId,
                    action: "NOTIFICATION_PREFERENCES_UPDATED",
                    entityType: "NotificationPreference",
                    entityId: nextRow.id,
                    correlationId: (0, node_crypto_1.randomUUID)(),
                    newState: {
                        enabled: nextRow.enabled,
                        digestTime: input.digestTime,
                        inApp: normalizedChannels.inApp,
                        telegramEnabled: normalizedChannels.telegram?.enabled ?? false,
                    },
                },
            });
            return nextRow;
        });
        return {
            outletId: saved.outletId.toString(),
            enabled: saved.enabled,
            digestTime: dateToTimeString(saved.digestTime),
            channels: parseChannelsJson(saved.channels),
        };
    }
    async listNotifications(tenant, query = {}) {
        const limit = Math.min(Math.max(query.limit ?? contracts_1.DEFAULT_PAGE_LIMIT, 1), contracts_1.MAX_PAGE_LIMIT);
        const cursorId = query.cursor ? BigInt(query.cursor) : undefined;
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.notification.findMany({
            where: {
                outletId: tenant.outletId,
                ...(cursorId !== undefined ? { id: { lt: cursorId } } : {}),
            },
            orderBy: { id: "desc" },
            take: limit + 1,
            include: {
                deliveries: { orderBy: { id: "asc" } },
            },
        }));
        const hasMore = rows.length > limit;
        const pageRows = hasMore ? rows.slice(0, limit) : rows;
        const nextCursor = hasMore ? pageRows[pageRows.length - 1].id.toString() : null;
        return {
            items: pageRows.map((row) => ({
                id: row.id.toString(),
                outletId: row.outletId.toString(),
                businessDate: row.businessDate.toISOString().slice(0, 10),
                notificationType: row.notificationType,
                payload: row.payload,
                createdAt: row.createdAt.toISOString(),
                deliveries: row.deliveries.map((d) => ({
                    id: d.id.toString(),
                    channel: d.channel,
                    recipientKey: d.recipientKey,
                    status: d.status,
                    attemptCount: d.attemptCount,
                    nextAttemptAt: d.nextAttemptAt ? d.nextAttemptAt.toISOString() : null,
                    lastError: d.lastError,
                })),
            })),
            nextCursor,
        };
    }
    /**
     * Generates at most ONE daily digest per outlet per local timezone business date (T30, T41).
     * Never mutates inventory; enqueues optional Telegram delivery via persistent Jobs outbox (T31).
     */
    async generateDailyDigest(tenant, now = new Date()) {
        const pref = await this.getPreferences(tenant);
        const outcome = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const outlet = await tx.outlet.findUnique({
                where: { id: tenant.outletId },
                select: { id: true, name: true, timezone: true },
            });
            if (!outlet) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Outlet tidak ditemukan.");
            }
            const businessDate = (0, notifications_helpers_1.computeOutletBusinessDate)(now, outlet.timezone);
            const businessDateObj = new Date(`${businessDate}T00:00:00.000Z`);
            // Collect read-only operational snapshot for the digest (T41)
            const [stocks, openAnomalyCount, provisionalSalesCount, uncostedSalesCount, lastImport] = await Promise.all([
                tx.outletItemStock.findMany({
                    where: { outletId: tenant.outletId },
                    select: { currentQty: true, reorderPointQty: true },
                }),
                tx.stockAnomaly.count({
                    where: { outletId: tenant.outletId, investigationStatus: { not: "RESOLVED" } },
                }),
                tx.salesOrder.count({
                    where: { outletId: tenant.outletId, status: "POSTED", costingStatus: "PROVISIONAL" },
                }),
                tx.salesOrder.count({
                    where: { outletId: tenant.outletId, status: "POSTED", costingStatus: "UNCOSTED" },
                }),
                tx.importBatch.findFirst({
                    where: { outletId: tenant.outletId },
                    orderBy: { createdAt: "desc" },
                    select: { createdAt: true },
                }),
            ]);
            let lowStockCount = 0;
            let negativeStockCount = 0;
            for (const s of stocks) {
                const qty = new domain_1.KalaDecimal(s.currentQty.toFixed(6));
                const reorder = new domain_1.KalaDecimal(s.reorderPointQty.toFixed(6));
                if (qty.lt(0)) {
                    negativeStockCount += 1;
                }
                else if (qty.eq(0) || (reorder.gt(0) && qty.lte(reorder))) {
                    lowStockCount += 1;
                }
            }
            const payload = {
                outletName: outlet.name,
                timezone: outlet.timezone,
                businessDate,
                lowStockCount,
                negativeStockCount,
                openAnomalyCount,
                provisionalSalesCount,
                uncostedSalesCount,
                lastImportAt: lastImport ? lastImport.createdAt.toISOString() : null,
            };
            // Idempotent 1/day/outlet insert via UNIQUE (outlet_id, business_date, notification_type) (T30)
            const inserted = await tx.$queryRaw `
        INSERT INTO notifications (
          organization_id,
          outlet_id,
          business_date,
          notification_type,
          payload
        )
        VALUES (
          ${tenant.organizationId},
          ${tenant.outletId},
          ${businessDateObj}::date,
          ${exports.NOTIFICATION_TYPE_DAILY_DIGEST},
          ${JSON.stringify(payload)}::jsonb
        )
        ON CONFLICT (outlet_id, business_date, notification_type) DO NOTHING
        RETURNING id
      `;
            const created = inserted.length > 0;
            const notifRow = await tx.notification.findUniqueOrThrow({
                where: {
                    outletId_businessDate_notificationType: {
                        outletId: tenant.outletId,
                        businessDate: businessDateObj,
                        notificationType: exports.NOTIFICATION_TYPE_DAILY_DIGEST,
                    },
                },
                include: { deliveries: { orderBy: { id: "asc" } } },
            });
            let telegramDeliveryId = null;
            let telegramChatId = null;
            if (created && pref.enabled) {
                if (pref.channels.inApp) {
                    await tx.notificationDelivery.create({
                        data: {
                            organizationId: tenant.organizationId,
                            notificationId: notifRow.id,
                            channel: "IN_APP",
                            recipientKey: `outlet:${tenant.outletId.toString()}`,
                            status: "SENT",
                            attemptCount: 1,
                        },
                    });
                }
                if (pref.channels.telegram?.enabled && pref.channels.telegram.chatId) {
                    telegramChatId = pref.channels.telegram.chatId;
                    const tgDelivery = await tx.notificationDelivery.create({
                        data: {
                            organizationId: tenant.organizationId,
                            notificationId: notifRow.id,
                            channel: "TELEGRAM",
                            recipientKey: telegramChatId,
                            status: "PENDING",
                            attemptCount: 0,
                            nextAttemptAt: now,
                        },
                    });
                    telegramDeliveryId = tgDelivery.id;
                }
            }
            const finalNotif = await tx.notification.findUniqueOrThrow({
                where: { id: notifRow.id },
                include: { deliveries: { orderBy: { id: "asc" } } },
            });
            return {
                created,
                businessDate,
                telegramDeliveryId,
                telegramChatId,
                payload: finalNotif.payload,
                notification: {
                    id: finalNotif.id.toString(),
                    outletId: finalNotif.outletId.toString(),
                    businessDate: finalNotif.businessDate.toISOString().slice(0, 10),
                    notificationType: finalNotif.notificationType,
                    payload: finalNotif.payload,
                    createdAt: finalNotif.createdAt.toISOString(),
                    deliveries: finalNotif.deliveries.map((d) => ({
                        id: d.id.toString(),
                        channel: d.channel,
                        recipientKey: d.recipientKey,
                        status: d.status,
                        attemptCount: d.attemptCount,
                        nextAttemptAt: d.nextAttemptAt ? d.nextAttemptAt.toISOString() : null,
                        lastError: d.lastError,
                    })),
                },
            };
        });
        let telegramJobId = null;
        if (outcome.telegramDeliveryId !== null && outcome.telegramChatId !== null) {
            const enqueued = await this.jobsService.enqueueJob(tenant.organizationId, {
                outletId: tenant.outletId,
                jobType: exports.JOB_TYPE_TELEGRAM_DELIVERY,
                dedupeKey: `tg-delivery:${outcome.telegramDeliveryId.toString()}`,
                payload: {
                    deliveryId: outcome.telegramDeliveryId.toString(),
                    notificationId: outcome.notification.id,
                    chatId: outcome.telegramChatId,
                    text: (0, digest_formatter_1.formatDailyDigestTelegramText)(outcome.payload),
                },
                nextAttemptAt: now,
            });
            telegramJobId = enqueued.job.id;
        }
        return {
            created: outcome.created,
            businessDate: outcome.businessDate,
            notification: outcome.notification,
            telegramJobId,
        };
    }
    /**
     * Worker loop draining due `TELEGRAM_DELIVERY` jobs for a single organization under fail-closed RLS (T31, T42).
     * Network calls always execute OUTSIDE any database transaction.
     */
    async processPendingTelegramDeliveries(organizationId, workerId, now = new Date(), maxAttempts = notifications_helpers_1.DEFAULT_MAX_JOB_ATTEMPTS, baseDelayMs = notifications_helpers_1.DEFAULT_JOB_BASE_DELAY_MS) {
        let processed = 0;
        let sent = 0;
        let retried = 0;
        let deadLettered = 0;
        while (processed < 50) {
            const job = await this.jobsService.claimNextJob(organizationId, workerId, now, 60_000, exports.JOB_TYPE_TELEGRAM_DELIVERY);
            if (!job) {
                break;
            }
            processed += 1;
            const deliveryId = BigInt(String(job.payload["deliveryId"]));
            const chatId = String(job.payload["chatId"] ?? "");
            const text = String(job.payload["text"] ?? "");
            try {
                // Network call happens OUTSIDE DB transaction (SDD §1 & T31)
                await this.telegramSender.sendMessage({ chatId, text });
                await (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, (tx) => tx.notificationDelivery.update({
                    where: { id: deliveryId },
                    data: {
                        status: "SENT",
                        attemptCount: job.attemptCount,
                        nextAttemptAt: null,
                        lastError: null,
                    },
                }));
                await this.jobsService.completeJob(organizationId, BigInt(job.id), workerId);
                sent += 1;
            }
            catch (err) {
                const rawErr = err instanceof Error ? err.message : String(err);
                const safeErr = (0, notifications_helpers_1.redactSensitiveError)(rawErr);
                const failedJob = await this.jobsService.failJob(organizationId, BigInt(job.id), workerId, safeErr, now, maxAttempts, baseDelayMs);
                const decision = (0, notifications_helpers_1.computeRetryBackoffDecision)(job.attemptCount, maxAttempts, now, baseDelayMs);
                await (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, (tx) => tx.notificationDelivery.update({
                    where: { id: deliveryId },
                    data: {
                        status: failedJob.status === jobs_service_1.JOB_STATUS.DEAD_LETTER ? "FAILED" : "PENDING",
                        attemptCount: job.attemptCount,
                        nextAttemptAt: decision.nextAttemptAt,
                        lastError: safeErr,
                    },
                }));
                if (failedJob.status === jobs_service_1.JOB_STATUS.DEAD_LETTER) {
                    deadLettered += 1;
                }
                else {
                    retried += 1;
                }
            }
        }
        return { processed, sent, retried, deadLettered };
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __param(2, (0, common_1.Inject)(telegram_sender_port_1.TELEGRAM_SENDER_TOKEN)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jobs_service_1.JobsService, Object])
], NotificationsService);
//# sourceMappingURL=notifications.service.js.map