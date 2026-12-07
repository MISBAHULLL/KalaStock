import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ERROR_CODES,
  type InviteTeamMemberRequest,
  type UpdateTeamMemberRequest,
} from "@kalastock/contracts";
import { PERMISSIONS } from "../../common/auth/permissions";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { DomainException } from "../../common/errors/domain.exception";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";
import { generateOpaqueToken, hashPassword } from "../auth/auth-crypto";
import { assertLastOwnerProtected } from "./team.helpers";

export interface TeamMemberView {
  readonly id: string;
  readonly userId: string;
  readonly email: string;
  readonly role: string;
  readonly status: string;
  readonly outletStatus: string | null;
  readonly createdAt: string;
}

@Injectable()
export class TeamService {
  constructor(private readonly prisma: PrismaService) {}

  private assertTeamManage(tenant: TenantContext): void {
    if (!tenant.permissions.has(PERMISSIONS.TEAM_MANAGE)) {
      throw new DomainException(
        ERROR_CODES.TENANT_ACCESS_DENIED,
        "Izin team.manage diperlukan untuk mengelola anggota tim.",
      );
    }
  }

  async listMembers(tenant: TenantContext): Promise<readonly TeamMemberView[]> {
    this.assertTeamManage(tenant);

    const { orgMembers, outletMembers } = await withTenantContext(
      this.prisma,
      tenant.organizationId,
      async (tx) => {
        const [members, outletMems] = await Promise.all([
          tx.organizationMembership.findMany({
            where: { organizationId: tenant.organizationId },
            orderBy: { id: "asc" },
            include: { user: { select: { email: true } } },
          }),
          tx.outletMembership.findMany({
            where: { outletId: tenant.outletId },
            select: { userId: true, status: true },
          }),
        ]);
        return { orgMembers: members, outletMembers: outletMems };
      },
    );

    const outletStatusByUser = new Map<string, string>(
      outletMembers.map((m) => [m.userId.toString(), m.status]),
    );

    return orgMembers.map((m) => ({
      id: m.id.toString(),
      userId: m.userId.toString(),
      email: m.user.email,
      role: m.role,
      status: m.status,
      outletStatus: outletStatusByUser.get(m.userId.toString()) ?? null,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  /**
   * Invites an existing or new email into the organization + active outlet with a granular RBAC role (T36, T42).
   * Never logs or exposes credentials/tokens.
   */
  async inviteMember(
    tenant: TenantContext,
    input: InviteTeamMemberRequest,
    correlationId: string = randomUUID(),
  ): Promise<TeamMemberView> {
    this.assertTeamManage(tenant);

    const normalizedEmail = input.email.trim().toLowerCase();
    const initialPlaceholderHash = await hashPassword(generateOpaqueToken());

    const created = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      let user = await tx.user.findFirst({
        where: { email: normalizedEmail },
        select: { id: true, email: true },
      });

      if (!user) {
        user = await tx.user.create({
          data: {
            email: normalizedEmail,
            passwordHash: initialPlaceholderHash,
            status: "ACTIVE",
          },
          select: { id: true, email: true },
        });
      }

      const existingMembership = await tx.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId: tenant.organizationId,
            userId: user.id,
          },
        },
        select: { id: true },
      });

      if (existingMembership) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Pengguna dengan email tersebut sudah terdaftar di organisasi ini.",
          { email: normalizedEmail },
          409,
        );
      }

      const orgMembership = await tx.organizationMembership.create({
        data: {
          organizationId: tenant.organizationId,
          userId: user.id,
          role: input.role,
          status: "ACTIVE",
        },
      });

      await tx.outletMembership.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          userId: user.id,
          status: "ACTIVE",
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          actorId: tenant.userId,
          action: "TEAM_MEMBER_INVITED",
          entityType: "OrganizationMembership",
          entityId: orgMembership.id,
          correlationId,
          newState: {
            userId: user.id.toString(),
            email: user.email,
            role: orgMembership.role,
            status: orgMembership.status,
          } as Prisma.InputJsonValue,
        },
      });

      return { orgMembership, email: user.email };
    });

    return {
      id: created.orgMembership.id.toString(),
      userId: created.orgMembership.userId.toString(),
      email: created.email,
      role: created.orgMembership.role,
      status: created.orgMembership.status,
      outletStatus: "ACTIVE",
      createdAt: created.orgMembership.createdAt.toISOString(),
    };
  }

  /**
   * Updates a member's role and/or status while enforcing Last-Owner protection (SDD §4)
   * and revoking active sessions on privilege change or suspension.
   */
  async updateMember(
    tenant: TenantContext,
    membershipId: bigint,
    input: UpdateTeamMemberRequest,
    correlationId: string = randomUUID(),
  ): Promise<TeamMemberView> {
    this.assertTeamManage(tenant);

    const updated = await withTenantContext(this.prisma, tenant.organizationId, async (tx) => {
      // Lock organization row to serialize concurrent owner role mutations
      await tx.$queryRaw`
        SELECT id FROM organizations WHERE id = ${tenant.organizationId} FOR UPDATE
      `;

      const existing = await tx.organizationMembership.findUnique({
        where: { id: membershipId },
        include: { user: { select: { email: true } } },
      });

      if (!existing || existing.organizationId !== tenant.organizationId) {
        throw new DomainException(ERROR_CODES.NOT_FOUND, "Anggota tim tidak ditemukan.");
      }

      const nextRole = input.role ?? existing.role;
      const nextStatus = input.status ?? existing.status;

      const activeOwnerCount = await tx.organizationMembership.count({
        where: {
          organizationId: tenant.organizationId,
          role: "OWNER",
          status: "ACTIVE",
        },
      });

      assertLastOwnerProtected({
        currentRole: existing.role,
        currentStatus: existing.status,
        nextRole,
        nextStatus,
        activeOwnerCount,
      });

      const saved = await tx.organizationMembership.update({
        where: { id: membershipId },
        data: {
          role: nextRole,
          status: nextStatus,
        },
      });

      // Keep active outlet membership status synchronized
      await tx.outletMembership.updateMany({
        where: {
          organizationId: tenant.organizationId,
          userId: existing.userId,
        },
        data: { status: nextStatus },
      });

      // Revoke existing sessions on role change or suspension (SDD §4 session rotation on privilege change)
      if (nextRole !== existing.role || nextStatus !== existing.status) {
        await tx.session.updateMany({
          where: {
            userId: existing.userId,
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          organizationId: tenant.organizationId,
          outletId: tenant.outletId,
          actorId: tenant.userId,
          action: "TEAM_MEMBER_UPDATED",
          entityType: "OrganizationMembership",
          entityId: saved.id,
          correlationId,
          previousState: {
            role: existing.role,
            status: existing.status,
          } as Prisma.InputJsonValue,
          newState: {
            role: saved.role,
            status: saved.status,
          } as Prisma.InputJsonValue,
        },
      });

      return { saved, email: existing.user.email };
    });

    return {
      id: updated.saved.id.toString(),
      userId: updated.saved.userId.toString(),
      email: updated.email,
      role: updated.saved.role,
      status: updated.saved.status,
      outletStatus: updated.saved.status,
      createdAt: updated.saved.createdAt.toISOString(),
    };
  }
}
