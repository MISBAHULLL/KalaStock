import { Injectable } from "@nestjs/common";
import { ERROR_CODES, type CreateOrganizationRequest } from "@kalastock/contracts";
import { isOrgRole, ORG_ROLES, type OrgRole, type Permission } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import {
  evaluateOrganizationTrial,
  type WorkspaceTrialStatus,
} from "../../common/auth/trial-policy";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";

export interface UserWorkspaceOption {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly outletId: string;
  readonly outletName: string;
  readonly role: OrgRole;
}

export interface OnboardingWorkspaceResult {
  readonly organizationId: string;
  readonly outletId: string;
  readonly role: OrgRole;
}

export interface WorkspaceProfileResponse {
  readonly organization: {
    readonly id: string;
    readonly name: string;
    readonly currency: string;
    readonly status: string;
  };
  readonly outlet: {
    readonly id: string;
    readonly name: string;
    readonly timezone: string;
    readonly status: string;
  };
  readonly role: OrgRole;
  readonly permissions: readonly Permission[];
  readonly trial: WorkspaceTrialStatus;
}

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}


  async createOrganization(
  userId: bigint,
  input: CreateOrganizationRequest,
): Promise<OnboardingWorkspaceResult> {
  return this.prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: {
        name: input.name,
        currency: input.currency,
        status: "ACTIVE",
      },
    });

    await tx.$executeRaw`SELECT set_config('app.organization_id', ${org.id.toString()}, true)`;

    const outlet = await tx.outlet.create({
      data: {
        organizationId: org.id,
        name: input.outletName,
        timezone: input.timezone,
        status: "ACTIVE",
      },
    });

    await tx.organizationMembership.create({
      data: {
        organizationId: org.id,
        userId,
        role: ORG_ROLES.OWNER,
        status: "ACTIVE",
      },
    });

    await tx.outletMembership.create({
      data: {
        organizationId: org.id,
        outletId: outlet.id,
        userId,
        status: "ACTIVE",
      },
    });

    return {
      organizationId: org.id.toString(),
      outletId: outlet.id.toString(),
      role: ORG_ROLES.OWNER,
    };
  });
}

  async listUserWorkspaces(userId: bigint): Promise<readonly UserWorkspaceOption[]> {
    const organizations = await this.prisma.organization.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true },
      orderBy: { id: "asc" },
    });

    const results: UserWorkspaceOption[] = [];

    for (const org of organizations) {
      const match = await withTenantContext(this.prisma, org.id, async (tx) => {
        const orgMember = await tx.organizationMembership.findUnique({
          where: { organizationId_userId: { organizationId: org.id, userId } },
          select: { role: true, status: true },
        });
        if (!orgMember || orgMember.status !== "ACTIVE" || !isOrgRole(orgMember.role)) {
          return null;
        }

        const outletMember = await tx.outletMembership.findFirst({
          where: { organizationId: org.id, userId, status: "ACTIVE" },
          orderBy: { outletId: "asc" },
          select: {
            outlet: {
              select: { id: true, name: true, status: true },
            },
          },
        });
        if (!outletMember || outletMember.outlet.status !== "ACTIVE") {
          return null;
        }

        return {
          organizationId: org.id.toString(),
          organizationName: org.name,
          outletId: outletMember.outlet.id.toString(),
          outletName: outletMember.outlet.name,
          role: orgMember.role,
        } satisfies UserWorkspaceOption;
      });

      if (match) {
        results.push(match);
      }
    }

    return results;
  }

  async getWorkspace(
    tenant: TenantContext,
    userEmail: string = "",
  ): Promise<WorkspaceProfileResponse> {
    const data = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      const organization = await tx.organization.findUnique({
        where: { id: tenant.organizationId },
        select: { id: true, name: true, currency: true, status: true, createdAt: true },
      });

      const outlet = await tx.outlet.findUnique({
        where: { id: tenant.outletId },
        select: { id: true, organizationId: true, name: true, timezone: true, status: true },
      });

      if (!organization || !outlet || outlet.organizationId !== tenant.organizationId) {
        return null;
      }

      return { organization, outlet };
    });

    if (!data) {
      throw new DomainException(ERROR_CODES.NOT_FOUND, "Workspace tidak ditemukan.");
    }

    return {
      organization: {
        id: data.organization.id.toString(),
        name: data.organization.name,
        currency: data.organization.currency,
        status: data.organization.status,
      },
      outlet: {
        id: data.outlet.id.toString(),
        name: data.outlet.name,
        timezone: data.outlet.timezone,
        status: data.outlet.status,
      },
      role: tenant.role,
      permissions: Array.from(tenant.permissions).sort(),
      trial: evaluateOrganizationTrial(data.organization, userEmail),
    };
  }
}

export { ORG_ROLES };
