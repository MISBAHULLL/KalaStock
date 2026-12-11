"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TeamService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const auth_crypto_1 = require("../auth/auth-crypto");
const team_helpers_1 = require("./team.helpers");
let TeamService = class TeamService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    assertTeamManage(tenant) {
        if (!tenant.permissions.has(permissions_1.PERMISSIONS.TEAM_MANAGE)) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Izin team.manage diperlukan untuk mengelola anggota tim.");
        }
    }
    async listMembers(tenant) {
        this.assertTeamManage(tenant);
        const { orgMembers, outletMembers } = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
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
        });
        const outletStatusByUser = new Map(outletMembers.map((m) => [m.userId.toString(), m.status]));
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
    async inviteMember(tenant, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        this.assertTeamManage(tenant);
        const normalizedEmail = input.email.trim().toLowerCase();
        const initialPlaceholderHash = await (0, auth_crypto_1.hashPassword)((0, auth_crypto_1.generateOpaqueToken)());
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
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
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Pengguna dengan email tersebut sudah terdaftar di organisasi ini.", { email: normalizedEmail }, 409);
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
                    },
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
    async updateMember(tenant, membershipId, input, correlationId = (0, node_crypto_1.randomUUID)()) {
        this.assertTeamManage(tenant);
        const updated = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            // Lock organization row to serialize concurrent owner role mutations
            await tx.$queryRaw `
        SELECT id FROM organizations WHERE id = ${tenant.organizationId} FOR UPDATE
      `;
            const existing = await tx.organizationMembership.findUnique({
                where: { id: membershipId },
                include: { user: { select: { email: true } } },
            });
            if (!existing || existing.organizationId !== tenant.organizationId) {
                throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Anggota tim tidak ditemukan.");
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
            (0, team_helpers_1.assertLastOwnerProtected)({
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
                    },
                    newState: {
                        role: saved.role,
                        status: saved.status,
                    },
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
};
exports.TeamService = TeamService;
exports.TeamService = TeamService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TeamService);
//# sourceMappingURL=team.service.js.map