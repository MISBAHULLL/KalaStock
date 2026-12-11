import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import {
  createOrganizationSchema,
  ERROR_CODES,
  type CreateOrganizationRequest,
} from "@kalastock/contracts";
import { AuthGuard } from "../../common/auth/auth.guard";
import { TenantGuard } from "../../common/auth/tenant.guard";
import type { AuthenticatedRequest } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { OrganizationsService } from "./organizations.service";

@Controller()
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post("organizations")
  @HttpCode(201)
  @UseGuards(AuthGuard)
  async createOrganization(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationRequest,
  ) {
    if (!req.authUser) {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Autentikasi diperlukan.");
    }
    return this.organizationsService.createOrganization(req.authUser.userId, body);
  }

  @Get("organizations/mine")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async listMyWorkspaces(@Req() req: AuthenticatedRequest) {
    if (!req.authUser) {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Autentikasi diperlukan.");
    }
    const items = await this.organizationsService.listUserWorkspaces(req.authUser.userId);
    return { items };
  }

  @Get("workspace")
  @HttpCode(200)
  @UseGuards(AuthGuard, TenantGuard)
  async getWorkspace(@Req() req: AuthenticatedRequest) {
    if (!req.tenantContext) {
      throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Konteks tenant tidak tersedia.");
    }
    return this.organizationsService.getWorkspace(
      req.tenantContext,
      req.authUser?.email ?? "",
    );
  }
}
