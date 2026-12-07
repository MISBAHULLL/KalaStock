import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ERROR_CODES,
  idStringSchema,
  inviteTeamMemberSchema,
  listAuditLogsQuerySchema,
  updateTeamMemberSchema,
  type InviteTeamMemberRequest,
  type UpdateTeamMemberRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { PERMISSIONS } from "../../common/auth/permissions";
import { PermissionsGuard } from "../../common/auth/permissions.guard";
import { RequirePermissions } from "../../common/auth/require-permissions.decorator";
import type { AuthenticatedRequest, TenantContext } from "../../common/auth/tenant-context.types";
import { TenantGuard } from "../../common/auth/tenant.guard";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { AuditLogsService } from "./audit-logs.service";
import { TeamService } from "./team.service";

interface CsvHttpResponse {
  setHeader(name: string, value: string): unknown;
  status(code: number): { send(body: string): unknown };
}

function requireTenant(req: AuthenticatedRequest): TenantContext {
  if (!req.tenantContext) {
    throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
  }
  return req.tenantContext;
}

@Controller("team")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get("members")
  @RequirePermissions(PERMISSIONS.TEAM_MANAGE)
  async listMembers(@Req() req: AuthenticatedRequest) {
    const items = await this.teamService.listMembers(requireTenant(req));
    return { items };
  }

  @Post("invitations")
  @HttpCode(201)
  @RequirePermissions(PERMISSIONS.TEAM_MANAGE)
  async inviteMember(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(inviteTeamMemberSchema)) body: InviteTeamMemberRequest,
  ) {
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.teamService.inviteMember(requireTenant(req), body, reqWithId.requestId);
  }

  @Patch("members/:id")
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.TEAM_MANAGE)
  async updateMember(
    @Req() req: AuthenticatedRequest,
    @Param("id") rawId: string,
    @Body(new ZodValidationPipe(updateTeamMemberSchema)) body: UpdateTeamMemberRequest,
  ) {
    const parsedId = idStringSchema.safeParse(rawId);
    if (!parsedId.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "ID anggota tim tidak valid.");
    }
    const reqWithId = req as AuthenticatedRequest & { requestId?: string };
    return this.teamService.updateMember(
      requireTenant(req),
      BigInt(parsedId.data),
      body,
      reqWithId.requestId,
    );
  }
}

@Controller("audit-logs")
@UseGuards(AuthGuard, TenantGuard, PermissionsGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  async listAuditLogs(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
  ) {
    const parsed = listAuditLogsQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Filter query audit log tidak valid.");
    }
    return this.auditLogsService.listAuditLogs(requireTenant(req), parsed.data);
  }

  @Get("export")
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  async exportAuditLogs(
    @Req() req: AuthenticatedRequest,
    @Query() rawQuery: Record<string, unknown>,
    @Res() res: CsvHttpResponse,
  ) {
    const parsed = listAuditLogsQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw new DomainException(ERROR_CODES.VALIDATION_ERROR, "Filter ekspor audit log tidak valid.");
    }
    const result = await this.auditLogsService.exportAuditLogsCsv(requireTenant(req), parsed.data);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    res.status(200).send(result.csv);
  }
}
