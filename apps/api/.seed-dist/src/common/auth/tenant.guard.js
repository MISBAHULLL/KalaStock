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
exports.TenantGuard = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const domain_exception_1 = require("../errors/domain.exception");
const permissions_1 = require("./permissions");
function readSingleHeader(headers, name) {
    const value = headers[name];
    return Array.isArray(value) ? value[0] : value;
}
/**
 * Verifies active organization & outlet membership for the authenticated user.
 * Request headers `x-organization-id` and `x-outlet-id` are ONLY selectors, never proof of access.
 */
let TenantGuard = class TenantGuard {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        if (!req.authUser) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.UNAUTHENTICATED, "Autentikasi diperlukan.");
        }
        const orgHeader = readSingleHeader(req.headers, "x-organization-id");
        const outletHeader = readSingleHeader(req.headers, "x-outlet-id");
        const parsedOrg = contracts_1.idStringSchema.safeParse(orgHeader);
        const parsedOutlet = contracts_1.idStringSchema.safeParse(outletHeader);
        if (!parsedOrg.success || !parsedOutlet.success) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Selector organisasi atau outlet tidak valid.");
        }
        const organizationId = BigInt(parsedOrg.data);
        const outletId = BigInt(parsedOutlet.data);
        const { userId } = req.authUser;
        // Query inside transaction-local RLS context so runtime role `kalastock_app` can verify membership safely.
        const membership = await (0, tenant_context_1.withTenantContext)(this.prisma, organizationId, async (tx) => {
            const orgMember = await tx.organizationMembership.findUnique({
                where: { organizationId_userId: { organizationId, userId } },
                select: { role: true, status: true },
            });
            if (!orgMember || orgMember.status !== "ACTIVE" || !(0, permissions_1.isOrgRole)(orgMember.role)) {
                return null;
            }
            const outletMember = await tx.outletMembership.findUnique({
                where: { outletId_userId: { outletId, userId } },
                select: { organizationId: true, status: true },
            });
            if (!outletMember ||
                outletMember.status !== "ACTIVE" ||
                outletMember.organizationId !== organizationId) {
                return null;
            }
            return { role: orgMember.role };
        });
        if (!membership) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED, "Akses tenant ditolak.");
        }
        req.tenantContext = {
            userId,
            organizationId,
            outletId,
            role: membership.role,
            permissions: (0, permissions_1.getPermissionsForRole)(membership.role),
        };
        return true;
    }
};
exports.TenantGuard = TenantGuard;
exports.TenantGuard = TenantGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], TenantGuard);
//# sourceMappingURL=tenant.guard.js.map