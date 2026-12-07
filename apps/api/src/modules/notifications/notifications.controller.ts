import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ERROR_CODES,
  listNotificationsQuerySchema,
  triggerDailyDigestSchema,
  updateNotificationPreferencesSchema,
  type TriggerDailyDigestRequest,
  type UpdateNotificationPreferencesRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { NotificationsService } from "./notifications.service";

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("notifications")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async listNotifications(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const parsed = listNotificationsQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Filter query notifikasi tidak valid.");
    }
    return this.notificationsService.listNotifications(requireTenant(req), parsed.data);
  }

  @Post("digest/run")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.SETTINGS_WRITE)
  async runDigestNow(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(triggerDailyDigestSchema)) body: TriggerDailyDigestRequest,
  ) {
    const now = body.now ? new Date(body.now) : new Date();
    return this.notificationsService.generateDailyDigest(requireTenant(req), now);
  }
}

@Controller("settings/notifications")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class NotificationSettingsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async getPreferences(@Req() req: AuthenticatedRequest) {
    return this.notificationsService.getPreferences(requireTenant(req));
  }

  @Patch()
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.SETTINGS_WRITE)
  async updatePreferences(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(updateNotificationPreferencesSchema))
    body: UpdateNotificationPreferencesRequest,
  ) {
    return this.notificationsService.updatePreferences(requireTenant(req), body);
  }
}
