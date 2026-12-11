import { type TriggerDailyDigestRequest, type UpdateNotificationPreferencesRequest } from "@kalastock/contracts";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { NotificationsService } from "./notifications.service";
export declare class NotificationsController {
    private readonly notificationsService;
    constructor(notificationsService: NotificationsService);
    listNotifications(req: AuthenticatedRequest, rawQuery: Record<string, unknown>): Promise<import("@kalastock/contracts").CursorPage<import("./notifications.service").NotificationItemView>>;
    runDigestNow(req: AuthenticatedRequest, body: TriggerDailyDigestRequest): Promise<import("./notifications.service").GenerateDailyDigestResult>;
}
export declare class NotificationSettingsController {
    private readonly notificationsService;
    constructor(notificationsService: NotificationsService);
    getPreferences(req: AuthenticatedRequest): Promise<import("./notifications.service").NotificationPreferenceView>;
    updatePreferences(req: AuthenticatedRequest, body: UpdateNotificationPreferencesRequest): Promise<import("./notifications.service").NotificationPreferenceView>;
}
//# sourceMappingURL=notifications.controller.d.ts.map