import { type CursorPage, type ListNotificationsQuery, type NotificationChannelsConfig, type UpdateNotificationPreferencesRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { type DailyDigestPayload } from "./digest-formatter";
import { JobsService } from "./jobs.service";
import { type TelegramSenderPort } from "./telegram-sender.port";
export declare const NOTIFICATION_TYPE_DAILY_DIGEST = "DAILY_DIGEST";
export declare const JOB_TYPE_TELEGRAM_DELIVERY = "TELEGRAM_DELIVERY";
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
export declare class NotificationsService {
    private readonly prisma;
    private readonly jobsService;
    private readonly telegramSender;
    constructor(prisma: PrismaService, jobsService: JobsService, telegramSender?: TelegramSenderPort);
    getPreferences(tenant: TenantContext): Promise<NotificationPreferenceView>;
    updatePreferences(tenant: TenantContext, input: UpdateNotificationPreferencesRequest): Promise<NotificationPreferenceView>;
    listNotifications(tenant: TenantContext, query?: ListNotificationsQuery): Promise<CursorPage<NotificationItemView>>;
    /**
     * Generates at most ONE daily digest per outlet per local timezone business date (T30, T41).
     * Never mutates inventory; enqueues optional Telegram delivery via persistent Jobs outbox (T31).
     */
    generateDailyDigest(tenant: TenantContext, now?: Date): Promise<GenerateDailyDigestResult>;
    /**
     * Worker loop draining due `TELEGRAM_DELIVERY` jobs for a single organization under fail-closed RLS (T31, T42).
     * Network calls always execute OUTSIDE any database transaction.
     */
    processPendingTelegramDeliveries(organizationId: bigint, workerId: string, now?: Date, maxAttempts?: number, baseDelayMs?: number): Promise<ProcessTelegramDeliveryResult>;
}
//# sourceMappingURL=notifications.service.d.ts.map