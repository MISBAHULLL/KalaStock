import { randomUUID } from "node:crypto";
import { Inject, Injectable, Optional } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  DEFAULT_PAGE_LIMIT,
  ERROR_CODES,
  MAX_PAGE_LIMIT,
  type CursorPage,
  type ListNotificationsQuery,
  type NotificationChannelsConfig,
  type UpdateNotificationPreferencesRequest,
} from "@kalastock/contracts";
import { KalaDecimal } from "@kalastock/domain";
import { PERMISSIONS } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import {
  formatDailyDigestTelegramText,
  type DailyDigestPayload,
} from "./digest-formatter";
import { JOB_STATUS, JobsService } from "./jobs.service";
import {
  computeOutletBusinessDate,
  computeRetryBackoffDecision,
  DEFAULT_JOB_BASE_DELAY_MS,
  DEFAULT_MAX_JOB_ATTEMPTS,
  redactSensitiveError,
} from "./notifications.helpers";
import {
  HttpTelegramSender,
  TELEGRAM_SENDER_TOKEN,
  type TelegramSenderPort,
} from "./telegram-sender.port";

export const NOTIFICATION_TYPE_DAILY_DIGEST = "DAILY_DIGEST";
export const JOB_TYPE_TELEGRAM_DELIVERY = "TELEGRAM_DELIVERY";

export interface NotificationPreferenceView {
  readonly outletId: string;
  readonly enabled: boolean;
  readonly digestTime: string;
  readonly channels: NotificationChannelsConfig;
}

export interface NotificationDeliveryView {
  readonly id: string;
  readonly channel: string;
  readonly recipientKey: string;
  readonly status: string;
  readonly attemptCount: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
}

export interface NotificationItemView {
  readonly id: string;
  readonly outletId: string;
  readonly businessDate: string;
  readonly notificationType: string;
  readonly payload: DailyDigestPayload;
  readonly createdAt: string;
  readonly deliveries: readonly NotificationDeliveryView[];
}

export interface GenerateDailyDigestResult {
  readonly created: boolean;
  readonly businessDate: string;
  readonly notification: NotificationItemView;
  readonly telegramJobId: string | null;
}

export interface ProcessTelegramDeliveryResult {
  readonly processed: number;
  readonly sent: number;
  readonly retried: number;
  readonly deadLettered: number;
}

function parseChannelsJson(raw: unknown): NotificationChannelsConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { inApp: true, telegram: { enabled: false, chatId: null } };
  }
  const obj = raw as Record<string, unknown>;
  const inApp = typeof obj["inApp"] === "boolean" ? obj["inApp"] : true;
  const tgRaw = obj["telegram"];
  if (tgRaw && typeof tgRaw === "object" && !Array.isArray(tgRaw)) {
    const tg = tgRaw as Record<string, unknown>;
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

function timeStringToDate(hhmm: string): Date {
  return new Date(`1970-01-01T${hhmm}:00.000Z`);
}

function dateToTimeString(d: Date): string {
  return d.toISOString().slice(11, 16);
}

@Injectable()
export class NotificationsService {
  private readonly telegramSender: TelegramSenderPort;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobsService: JobsService,
    @Optional()
    @Inject(TELEGRAM_SENDER_TOKEN)
    telegramSender?: TelegramSenderPort,
  ) {
    this.telegramSender = telegramSender ?? new HttpTelegramSender();
  }

  async getPreferences(tenant: TenantContext): Promise<NotificationPreferenceView> {
    const pref = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.notificationPreference.findUnique({
        where: { outletId: tenant.outletId },
      }),
    );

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

  async updatePreferences(
    tenant: TenantContext,
    input: UpdateNotificationPreferencesRequest,
  ): Promise<NotificationPreferenceView> {
    if (!tenant.permissions.has(PERMISSIONS.SETTINGS_WRITE)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin settings.write diperlukan untuk mengubah preferensi notifikasi.",
      );
    }

    if (input.channels.telegram?.enabled && !input.channels.telegram.chatId) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "chatId Telegram wajib diisi saat kanal Telegram diaktifkan.",
      );
    }

    const normalizedChannels: NotificationChannelsConfig = {
      inApp: input.channels.inApp,
      telegram: {
        enabled: input.channels.telegram?.enabled ?? false,
        chatId: input.channels.telegram?.chatId ?? null,
      },
    };

    const saved = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const existing = await tx.notificationPreference.findUnique({
        where: { outletId: tenant.outletId },
      });

      const nextRow = existing
        ? await tx.notificationPreference.update({
            where: { id: existing.id },
            data: {
              enabled: input.enabled,
              digestTime: timeStringToDate(input.digestTime),
              channels: normalizedChannels as unknown as Prisma.InputJsonValue,
            },
          })
        : await tx.notificationPreference.create({
            data: {
              organizationId: tenant.organizationId,
              outletId: tenant.outletId,
              enabled: input.enabled,
              digestTime: timeStringToDate(input.digestTime),
              channels: normalizedChannels as unknown as Prisma.InputJsonValue,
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
          correlationId: randomUUID(),
          newState: {
            enabled: nextRow.enabled,
            digestTime: input.digestTime,
            inApp: normalizedChannels.inApp,
            telegramEnabled: normalizedChannels.telegram?.enabled ?? false,
          } as Prisma.InputJsonValue,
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

  async listNotifications(
    tenant: TenantContext,
    query: ListNotificationsQuery = {},
  ): Promise<CursorPage<NotificationItemView>> {
    const limit = Math.min(Math.max(query.limit ?? DEFAULT_PAGE_LIMIT, 1), MAX_PAGE_LIMIT);
    const cursorId = query.cursor ? BigInt(query.cursor) : undefined;

    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.notification.findMany({
        where: {
          outletId: tenant.outletId,
          ...(cursorId !== undefined ? { id: { lt: cursorId } } : {}),
        },
        orderBy: { id: "desc" },
        take: limit + 1,
        include: {
          deliveries: { orderBy: { id: "asc" } },
        },
      }),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]!.id.toString() : null;

    return {
      items: pageRows.map((row) => ({
        id: row.id.toString(),
        outletId: row.outletId.toString(),
        businessDate: row.businessDate.toISOString().slice(0, 10),
        notificationType: row.notificationType,
        payload: row.payload as unknown as DailyDigestPayload,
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
  async generateDailyDigest(
    tenant: TenantContext,
    now: Date = new Date(),
  ): Promise<GenerateDailyDigestResult> {
    const pref = await this.getPreferences(tenant);

    const outcome = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const outlet = await tx.outlet.findUnique({
        where: { id: tenant.outletId },
        select: { id: true, name: true, timezone: true },
      });
      if (!outlet) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Outlet tidak ditemukan.");
      }

      const businessDate = computeOutletBusinessDate(now, outlet.timezone);
      const businessDateObj = new Date(`${businessDate}T00:00:00.000Z`);

      // Collect read-only operational snapshot for the digest (T41)
      const [stocks, openAnomalyCount, provisionalSalesCount, uncostedSalesCount, lastImport] =
        await Promise.all([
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
        const qty = new KalaDecimal(s.currentQty.toFixed(6));
        const reorder = new KalaDecimal(s.reorderPointQty.toFixed(6));
        if (qty.lt(0)) {
          negativeStockCount += 1;
        } else if (qty.eq(0) || (reorder.gt(0) && qty.lte(reorder))) {
          lowStockCount += 1;
        }
      }

      const payload: DailyDigestPayload = {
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
      const inserted = await tx.$queryRaw<Array<{ id: bigint }>>`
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
          ${NOTIFICATION_TYPE_DAILY_DIGEST},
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
            notificationType: NOTIFICATION_TYPE_DAILY_DIGEST,
          },
        },
        include: { deliveries: { orderBy: { id: "asc" } } },
      });

      let telegramDeliveryId: bigint | null = null;
      let telegramChatId: string | null = null;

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
        payload: finalNotif.payload as unknown as DailyDigestPayload,
        notification: {
          id: finalNotif.id.toString(),
          outletId: finalNotif.outletId.toString(),
          businessDate: finalNotif.businessDate.toISOString().slice(0, 10),
          notificationType: finalNotif.notificationType,
          payload: finalNotif.payload as unknown as DailyDigestPayload,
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

    let telegramJobId: string | null = null;
    if (outcome.telegramDeliveryId !== null && outcome.telegramChatId !== null) {
      const enqueued = await this.jobsService.enqueueJob(tenant.organizationId, {
        outletId: tenant.outletId,
        jobType: JOB_TYPE_TELEGRAM_DELIVERY,
        dedupeKey: `tg-delivery:${outcome.telegramDeliveryId.toString()}`,
        payload: {
          deliveryId: outcome.telegramDeliveryId.toString(),
          notificationId: outcome.notification.id,
          chatId: outcome.telegramChatId,
          text: formatDailyDigestTelegramText(outcome.payload),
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
  async processPendingTelegramDeliveries(
    organizationId: bigint,
    workerId: string,
    now: Date = new Date(),
    maxAttempts: number = DEFAULT_MAX_JOB_ATTEMPTS,
    baseDelayMs: number = DEFAULT_JOB_BASE_DELAY_MS,
  ): Promise<ProcessTelegramDeliveryResult> {
    let processed = 0;
    let sent = 0;
    let retried = 0;
    let deadLettered = 0;

    while (processed < 50) {
      const job = await this.jobsService.claimNextJob(
        organizationId,
        workerId,
        now,
        60_000,
        JOB_TYPE_TELEGRAM_DELIVERY,
      );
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

        await withTenantContext(this.prisma, organizationId, (tx) =>
          tx.notificationDelivery.update({
            where: { id: deliveryId },
            data: {
              status: "SENT",
              attemptCount: job.attemptCount,
              nextAttemptAt: null,
              lastError: null,
            },
          }),
        );

        await this.jobsService.completeJob(organizationId, BigInt(job.id), workerId);
        sent += 1;
      } catch (err) {
        const rawErr = err instanceof Error ? err.message : String(err);
        const safeErr = redactSensitiveError(rawErr);

        const failedJob = await this.jobsService.failJob(
          organizationId,
          BigInt(job.id),
          workerId,
          safeErr,
          now,
          maxAttempts,
          baseDelayMs,
        );

        const decision = computeRetryBackoffDecision(
          job.attemptCount,
          maxAttempts,
          now,
          baseDelayMs,
        );

        await withTenantContext(this.prisma, organizationId, (tx) =>
          tx.notificationDelivery.update({
            where: { id: deliveryId },
            data: {
              status: failedJob.status === JOB_STATUS.DEAD_LETTER ? "FAILED" : "PENDING",
              attemptCount: job.attemptCount,
              nextAttemptAt: decision.nextAttemptAt,
              lastError: safeErr,
            },
          }),
        );

        if (failedJob.status === JOB_STATUS.DEAD_LETTER) {
          deadLettered += 1;
        } else {
          retried += 1;
        }
      }
    }

    return { processed, sent, retried, deadLettered };
  }
}
