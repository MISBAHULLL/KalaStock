import { z } from "zod";
import { idStringSchema, isoTimestampSchema } from "./primitives";

export const digestTimeSchema = z
  .string()
  .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Format waktu digest harus HH:MM (24 jam)");

export const telegramChannelConfigSchema = z.object({
  enabled: z.boolean(),
  chatId: z
    .string()
    .trim()
    .regex(/^-?[0-9]{5,20}$/, "Telegram chatId harus berupa angka valid")
    .nullable()
    .optional(),
});

export const notificationChannelsSchema = z.object({
  inApp: z.boolean().default(true),
  telegram: telegramChannelConfigSchema.optional(),
});
export type NotificationChannelsConfig = z.infer<typeof notificationChannelsSchema>;

export const updateNotificationPreferencesSchema = z.object({
  enabled: z.boolean(),
  digestTime: digestTimeSchema,
  channels: notificationChannelsSchema,
});
export type UpdateNotificationPreferencesRequest = z.infer<
  typeof updateNotificationPreferencesSchema
>;

export const listNotificationsQuerySchema = z.object({
  cursor: idStringSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

export const triggerDailyDigestSchema = z.object({
  now: isoTimestampSchema.optional(),
});
export type TriggerDailyDigestRequest = z.infer<typeof triggerDailyDigestSchema>;
