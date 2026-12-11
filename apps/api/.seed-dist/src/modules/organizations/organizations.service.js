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
exports.ORG_ROLES = exports.OrganizationsService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../../common/auth/permissions");
Object.defineProperty(exports, "ORG_ROLES", { enumerable: true, get: function () { return permissions_1.ORG_ROLES; } });
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
let OrganizationsService = class OrganizationsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createOrganization(userId, input) {
        return this.prisma.$transaction(async (tx) => {
            const org = await tx.organization.create({
                data: {
                    name: input.name,
                    currency: input.currency,
                    status: "ACTIVE",
                },
            });
            await tx.$executeRaw `SELECT set_config('app.organization_id', ${org.id.toString()}, true)`;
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
                    role: permissions_1.ORG_ROLES.OWNER,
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
                role: permissions_1.ORG_ROLES.OWNER,
            };
        });
    }
    async listUserWorkspaces(userId) {
        const organizations = await this.prisma.organization.findMany({
            where: { status: "ACTIVE" },
            select: { id: true, name: true },
            orderBy: { id: "asc" },
        });
        const results = [];
        for (const org of organizations) {
            const match = await (0, tenant_context_1.withTenantContext)(this.prisma, org.id, async (tx) => {
                const orgMember = await tx.organizationMembership.findUnique({
                    where: { organizationId_userId: { organizationId: org.id, userId } },
                    select: { role: true, status: true },
                });
                if (!orgMember || orgMember.status !== "ACTIVE" || !(0, permissions_1.isOrgRole)(orgMember.role)) {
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
                };
            });
            if (match) {
                results.push(match);
            }
        }
        return results;
    }
    async getWorkspace(tenant) {
        const data = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, async (tx) => {
            const organization = await tx.organization.findUnique({
                where: { id: tenant.organizationId },
                select: { id: true, name: true, currency: true, status: true },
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
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Workspace tidak ditemukan.");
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
        };
    }
};
exports.OrganizationsService = OrganizationsService;
exports.OrganizationsService = OrganizationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], OrganizationsService);
//# sourceMappingURL=organizations.service.js.map