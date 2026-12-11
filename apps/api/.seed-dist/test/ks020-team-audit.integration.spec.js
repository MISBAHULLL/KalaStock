"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const contracts_1 = require("@kalastock/contracts");
const permissions_1 = require("../src/common/auth/permissions");
const organizations_service_1 = require("../src/modules/organizations/organizations.service");
const audit_logs_service_1 = require("../src/modules/team/audit-logs.service");
const team_service_1 = require("../src/modules/team/team.service");
const testDatabaseUrl = process.env["TEST_DATABASE_URL"] ??
    "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";
const migrationDatabaseUrl = process.env["MIGRATION_DATABASE_URL"] ??
    "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";
describe("KS-020: Granular RBAC (T36), Team Management & Last-Owner Protection, Redacted & Tenant-Isolated Audit Log Viewer/Export (T42)", () => {
    const appPrisma = new client_1.PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
    const migratorPrisma = new client_1.PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });
    const prismaLike = appPrisma;
    const orgsService = new organizations_service_1.OrganizationsService(prismaLike);
    const teamService = new team_service_1.TeamService(prismaLike);
    const auditService = new audit_logs_service_1.AuditLogsService(prismaLike);
    let ownerAId;
    let ownerBId;
    const extraUserIds = [];
    let orgAId;
    let outletAId;
    let orgBId;
    let outletBId;
    let ownerATenant;
    let ownerBTenant;
    let managerATenant;
    let inventoryStaffATenant;
    let salesStaffATenant;
    beforeAll(async () => {
        const suffix = Date.now().toString();
        const [uA, uB] = await Promise.all([
            migratorPrisma.user.create({
                data: { email: `ks020-a-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
            }),
            migratorPrisma.user.create({
                data: { email: `ks020-b-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
            }),
        ]);
        ownerAId = uA.id;
        ownerBId = uB.id;
        const wsA = await orgsService.createOrganization(ownerAId, {
            name: "Kopi KS020 Org A",
            outletName: "Outlet A",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        const wsB = await orgsService.createOrganization(ownerBId, {
            name: "Kopi KS020 Org B",
            outletName: "Outlet B",
            timezone: "Asia/Jakarta",
            currency: "IDR",
        });
        orgAId = BigInt(wsA.organizationId);
        outletAId = BigInt(wsA.outletId);
        orgBId = BigInt(wsB.organizationId);
        outletBId = BigInt(wsB.outletId);
        ownerATenant = {
            userId: ownerAId,
            organizationId: orgAId,
            outletId: outletAId,
            role: permissions_1.ORG_ROLES.OWNER,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.OWNER),
        };
        ownerBTenant = {
            userId: ownerBId,
            organizationId: orgBId,
            outletId: outletBId,
            role: permissions_1.ORG_ROLES.OWNER,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.OWNER),
        };
        managerATenant = {
            userId: ownerAId,
            organizationId: orgAId,
            outletId: outletAId,
            role: permissions_1.ORG_ROLES.MANAGER,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.MANAGER),
        };
        inventoryStaffATenant = {
            userId: ownerAId,
            organizationId: orgAId,
            outletId: outletAId,
            role: permissions_1.ORG_ROLES.INVENTORY_STAFF,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.INVENTORY_STAFF),
        };
        salesStaffATenant = {
            userId: ownerAId,
            organizationId: orgAId,
            outletId: outletAId,
            role: permissions_1.ORG_ROLES.SALES_STAFF,
            permissions: (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.SALES_STAFF),
        };
    });
    afterAll(async () => {
        for (const orgId of [orgAId, orgBId]) {
            await migratorPrisma.auditLog.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.outletMembership.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.organizationMembership.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.outlet.deleteMany({ where: { organizationId: orgId } });
            await migratorPrisma.organization.deleteMany({ where: { id: orgId } });
        }
        const allUserIds = [ownerAId, ownerBId, ...extraUserIds];
        await migratorPrisma.session.deleteMany({ where: { userId: { in: allUserIds } } });
        await migratorPrisma.user.deleteMany({ where: { id: { in: allUserIds } } });
        await appPrisma.$disconnect();
        await migratorPrisma.$disconnect();
    });
    it("T36: enforces granular V1 RBAC matrix across OWNER, MANAGER, INVENTORY_STAFF, and SALES_STAFF", async () => {
        const managerPerms = (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.MANAGER);
        expect(managerPerms.has(permissions_1.PERMISSIONS.COST_READ)).toBe(true);
        expect(managerPerms.has(permissions_1.PERMISSIONS.RECIPE_PUBLISH)).toBe(true);
        expect(managerPerms.has(permissions_1.PERMISSIONS.AUDIT_READ)).toBe(true);
        expect(managerPerms.has(permissions_1.PERMISSIONS.TEAM_MANAGE)).toBe(false);
        expect(managerPerms.has(permissions_1.PERMISSIONS.CORRECTION_APPROVE)).toBe(false);
        const invPerms = (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.INVENTORY_STAFF);
        expect(invPerms.has(permissions_1.PERMISSIONS.PURCHASE_POST)).toBe(true);
        expect(invPerms.has(permissions_1.PERMISSIONS.PRODUCTION_POST)).toBe(true);
        expect(invPerms.has(permissions_1.PERMISSIONS.COST_READ)).toBe(false);
        expect(invPerms.has(permissions_1.PERMISSIONS.SALES_POST)).toBe(false);
        expect(invPerms.has(permissions_1.PERMISSIONS.AUDIT_READ)).toBe(false);
        const salesPerms = (0, permissions_1.getPermissionsForRole)(permissions_1.ORG_ROLES.SALES_STAFF);
        expect(salesPerms.has(permissions_1.PERMISSIONS.SALES_POST)).toBe(true);
        expect(salesPerms.has(permissions_1.PERMISSIONS.SALES_IMPORT)).toBe(true);
        expect(salesPerms.has(permissions_1.PERMISSIONS.COST_READ)).toBe(false);
        expect(salesPerms.has(permissions_1.PERMISSIONS.PURCHASE_POST)).toBe(false);
        expect(salesPerms.has(permissions_1.PERMISSIONS.AUDIT_READ)).toBe(false);
        // Non-OWNER roles blocked from team management
        await expect(teamService.listMembers(managerATenant)).rejects.toMatchObject({
            code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED,
            statusCode: 403,
        });
        await expect(teamService.listMembers(inventoryStaffATenant)).rejects.toMatchObject({
            code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED,
            statusCode: 403,
        });
        await expect(auditService.listAuditLogs(salesStaffATenant)).rejects.toMatchObject({
            code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED,
            statusCode: 403,
        });
    });
    it("SDD §4: invites members with granular roles, blocks demoting/suspending the last OWNER, and revokes sessions on privilege change", async () => {
        const membersBefore = await teamService.listMembers(ownerATenant);
        expect(membersBefore).toHaveLength(1);
        const ownerMembershipId = BigInt(membersBefore[0].id);
        // Attempting to demote or suspend the sole active OWNER fails 422
        await expect(teamService.updateMember(ownerATenant, ownerMembershipId, { role: "MANAGER" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 422 });
        await expect(teamService.updateMember(ownerATenant, ownerMembershipId, { status: "SUSPENDED" })).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR, statusCode: 422 });
        // Invite a second OWNER and an INVENTORY_STAFF
        const suffix = Date.now().toString();
        const secondOwner = await teamService.inviteMember(ownerATenant, {
            email: `owner2-${suffix}@kalastock.test`,
            role: "OWNER",
        });
        extraUserIds.push(BigInt(secondOwner.userId));
        const invStaff = await teamService.inviteMember(ownerATenant, {
            email: `inv-${suffix}@kalastock.test`,
            role: "INVENTORY_STAFF",
        });
        extraUserIds.push(BigInt(invStaff.userId));
        // Create an active session for secondOwner so we can verify revocation on role downgrade
        await migratorPrisma.session.create({
            data: {
                userId: BigInt(secondOwner.userId),
                tokenHash: `hash-second-owner-${suffix}`,
                expiresAt: new Date(Date.now() + 3_600_000),
            },
        });
        // Now demoting secondOwner -> MANAGER succeeds (ownerA remains active OWNER) AND revokes session!
        const demoted = await teamService.updateMember(ownerATenant, BigInt(secondOwner.id), {
            role: "MANAGER",
        });
        expect(demoted.role).toBe("MANAGER");
        const activeSessions = await migratorPrisma.session.count({
            where: { userId: BigInt(secondOwner.userId), revokedAt: null },
        });
        expect(activeSessions).toBe(0);
    });
    it("T42: isolates audit logs across tenants and recursively redacts sensitive tokens/secrets in JSON & CSV exports", async () => {
        // Seed an audit entry containing sensitive fields in Org A and another in Org B
        await migratorPrisma.auditLog.create({
            data: {
                organizationId: orgAId,
                outletId: outletAId,
                actorId: ownerAId,
                action: "SENSITIVE_TEST_EVENT",
                entityType: "Integration",
                entityId: BigInt(1),
                correlationId: "corr-a-secret",
                newState: {
                    channel: "TELEGRAM",
                    botToken: "123456:SUPER_SECRET_TOKEN",
                    nested: {
                        passwordHash: "scrypt$secret$hash",
                        authorizationHeader: "Bearer eyJ.secret.jwt",
                        safeFlag: true,
                    },
                },
            },
        });
        await migratorPrisma.auditLog.create({
            data: {
                organizationId: orgBId,
                outletId: outletBId,
                actorId: ownerBId,
                action: "ORG_B_PRIVATE_ACTION",
                entityType: "Organization",
                entityId: orgBId,
                correlationId: "corr-b-only",
                newState: { note: "Rahasia Org B" },
            },
        });
        // MANAGER in Org A can view audit logs (AUDIT_READ), sees ONLY Org A, with all secrets redacted!
        const orgALogs = await auditService.listAuditLogs(managerATenant, {
            action: "SENSITIVE_TEST_EVENT",
        });
        expect(orgALogs.items).toHaveLength(1);
        const state = orgALogs.items[0].newState;
        expect(state["channel"]).toBe("TELEGRAM");
        expect(state["botToken"]).toBe("[REDACTED]");
        const nested = state["nested"];
        expect(nested["passwordHash"]).toBe("[REDACTED]");
        expect(nested["authorizationHeader"]).toBe("[REDACTED]");
        expect(nested["safeFlag"]).toBe(true);
        // Org A NEVER sees Org B's audit logs under RLS (T42), while Org B sees its own
        const crossTenantSearch = await auditService.listAuditLogs(ownerATenant, {
            action: "ORG_B_PRIVATE_ACTION",
        });
        expect(crossTenantSearch.items).toHaveLength(0);
        const orgBLogs = await auditService.listAuditLogs(ownerBTenant, {
            action: "ORG_B_PRIVATE_ACTION",
        });
        expect(orgBLogs.items).toHaveLength(1);
        // CSV export for Org A contains redacted values and ZERO raw secrets or Org B rows
        const csvExport = await auditService.exportAuditLogsCsv(ownerATenant);
        expect(csvExport.csv).toContain("[REDACTED]");
        expect(csvExport.csv).not.toContain("SUPER_SECRET_TOKEN");
        expect(csvExport.csv).not.toContain("scrypt$secret$hash");
        expect(csvExport.csv).not.toContain("ORG_B_PRIVATE_ACTION");
    });
});
//# sourceMappingURL=ks020-team-audit.integration.spec.js.map