import { Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ERROR_CODES, idStringSchema } from "@kalastock/contracts";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import { DomainException } from "../errors/domain.exception";
import { getPermissionsForRole, isOrgRole } from "./permissions";
import type { AuthenticatedRequest } from "./tenant-context.types";
import { evaluateOrganizationTrial } from "./trial-policy";

function readSingleHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Verifies active organization & outlet membership for the authenticated user.
 * Request headers `x-organization-id` and `x-outlet-id` are ONLY selectors, never proof of access.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!req.authUser) {
      throw new DomainException(ERROR_CODES.UNAUTHENTICATED, "Autentikasi diperlukan.");
    }

    const orgHeader = readSingleHeader(req.headers, "x-organization-id");
    const outletHeader = readSingleHeader(req.headers, "x-outlet-id");

    const parsedOrg = idStringSchema.safeParse(orgHeader);
    const parsedOutlet = idStringSchema.safeParse(outletHeader);
    if (!parsedOrg.success || !parsedOutlet.success) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Selector organisasi atau outlet tidak valid.",
      );
    }

    const organizationId = BigInt(parsedOrg.data);
    const outletId = BigInt(parsedOutlet.data);
    const { userId } = req.authUser;

    // Query inside transaction-local RLS context so runtime role `kalastock_app` can verify membership safely.
    const membership = await withTenantContext(this.prisma, organizationId, async (tx) => {
      const organization = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { createdAt: true, status: true },
      });

      if (!organization || (organization.status !== "ACTIVE" && organization.status !== "PAID" && organization.status !== "ENTERPRISE")) {
        return null;
      }

      const orgMember = await tx.organizationMembership.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { role: true, status: true },
      });

      if (!orgMember || orgMember.status !== "ACTIVE" || !isOrgRole(orgMember.role)) {
        return null;
      }

      const outletMember = await tx.outletMembership.findUnique({
        where: { outletId_userId: { outletId, userId } },
        select: { organizationId: true, status: true },
      });

      if (
        !outletMember ||
        outletMember.status !== "ACTIVE" ||
        outletMember.organizationId !== organizationId
      ) {
        return null;
      }

      return { role: orgMember.role, organization };
    });

    if (!membership) {
      throw new DomainException(ERROR_CODES.TENANT_ACCESS_DENIED, "Akses tenant ditolak.");
    }

    const trial = evaluateOrganizationTrial(membership.organization, req.authUser.email);
    if (trial.isExpired) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Masa percobaan demo privat 7 hari untuk outlet ini telah berakhir.",
        { trialEndsAt: trial.trialEndsAt },
      );
    }

    req.tenantContext = {
      userId,
      organizationId,
      outletId,
      role: membership.role,
      permissions: getPermissionsForRole(membership.role),
    };

    return true;
  }
}
