import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { JobsService } from "./jobs.service";
import {
  NotificationsController,
  NotificationSettingsController,
} from "./notifications.controller";
import { NotificationsService } from "./notifications.service";
import { HttpTelegramSender, TELEGRAM_SENDER_TOKEN } from "./telegram-sender.port";

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController, NotificationSettingsController],
  providers: [
    JobsService,
    NotificationsService,
    {
      provide: TELEGRAM_SENDER_TOKEN,
      useClass: HttpTelegramSender,
    },
  ],
  exports: [JobsService, NotificationsService],
})
export class NotificationsModule {}
