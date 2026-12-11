"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const auth_guard_1 = require("../src/common/auth/auth.guard");
const permissions_1 = require("../src/common/auth/permissions");
const permissions_guard_1 = require("../src/common/auth/permissions.guard");
const tenant_guard_1 = require("../src/common/auth/tenant.guard");
const auth_crypto_1 = require("../src/modules/auth/auth-crypto");
function createHttpContext(req) {
    return {
        switchToHttp: () => ({ getRequest: () => req }),
        getHandler: () => (() => undefined),
        getClass: () => class DummyController {
        },
    };
}
describe("KS-004 Unit 3: AuthGuard, TenantGuard & Owner/Staff RBAC (T02, T36)", () => {
    it("T36: hasRequiredPermissions allows OWNER and blocks STAFF on cost/approval/team permissions", () => {
        const ownerPerms = (0, permissions_1.getPermissionsForRole)("OWNER");
        const staffPerms = (0, permissions_1.getPermissionsForRole)("STAFF");
        expect((0, permissions_1.hasRequiredPermissions)(ownerPerms, [])).toBe(true);
        expect((0, permissions_1.hasRequiredPermissions)(ownerPerms, [
            permissions_1.PERMISSIONS.COST_READ,
            permissions_1.PERMISSIONS.CORRECTION_APPROVE,
            permissions_1.PERMISSIONS.TEAM_MANAGE,
        ])).toBe(true);
        expect((0, permissions_1.hasRequiredPermissions)(staffPerms, [permissions_1.PERMISSIONS.INVENTORY_READ])).toBe(true);
        expect((0, permissions_1.hasRequiredPermissions)(staffPerms, [permissions_1.PERMISSIONS.COST_READ])).toBe(false);
        expect((0, permissions_1.hasRequiredPermissions)(staffPerms, [permissions_1.PERMISSIONS.CORRECTION_APPROVE])).toBe(false);
        expect((0, permissions_1.hasRequiredPermissions)(staffPerms, [permissions_1.PERMISSIONS.TEAM_MANAGE])).toBe(false);
        expect((0, permissions_1.hasRequiredPermissions)(staffPerms, [permissions_1.PERMISSIONS.INVENTORY_READ, permissions_1.PERMISSIONS.COST_READ])).toBe(false);
    });
    it("T36: redactCostFields keeps financial fields for OWNER and completely omits them for STAFF", () => {
        const balanceRow = {
            itemId: "9",
            currentQty: "500.000000",
            avgUnitCost: "20.0000000000",
            signedBookValue: "10000.000000",
        };
        const ownerView = (0, permissions_1.redactCostFields)(balanceRow, (0, permissions_1.getPermissionsForRole)("OWNER"), [
            "avgUnitCost",
            "signedBookValue",
        ]);
        expect(ownerView).toEqual(balanceRow);
        expect(ownerView).not.toBe(balanceRow);
        const staffView = (0, permissions_1.redactCostFields)(balanceRow, (0, permissions_1.getPermissionsForRole)("STAFF"), [
            "avgUnitCost",
            "signedBookValue",
        ]);
        expect(staffView).toEqual({ itemId: "9", currentQty: "500.000000" });
        expect("avgUnitCost" in staffView).toBe(false);
        expect("signedBookValue" in staffView).toBe(false);
        // Original object must not be mutated
        expect(balanceRow.avgUnitCost).toBe("20.0000000000");
    });
    it("AuthGuard rejects missing/expired session with 401 and attaches authUser for valid session", async () => {
        const validRawToken = "valid-session-token-xyz";
        const validHash = (0, auth_crypto_1.hashToken)(validRawToken);
        const prismaStub = {
            session: {
                findUnique: async (args) => {
                    if (args.where.tokenHash !== validHash)
                        return null;
                    return {
                        id: 10n,
                        tokenHash: validHash,
                        expiresAt: new Date(Date.now() + 60_000),
                        revokedAt: null,
                        user: { id: 1n, email: "owner@kalastock.id", status: "ACTIVE" },
                    };
                },
            },
        };
        const guard = new auth_guard_1.AuthGuard(prismaStub);
        await expect(guard.canActivate(createHttpContext({ headers: {} }))).rejects.toMatchObject({ code: contracts_1.ERROR_CODES.UNAUTHENTICATED, statusCode: 401 });
        const req = {
            headers: { cookie: `ks_session=${validRawToken}` },
        };
        await expect(guard.canActivate(createHttpContext(req))).resolves.toBe(true);
        expect(req.authUser).toEqual({
            userId: 1n,
            email: "owner@kalastock.id",
            sessionId: 10n,
        });
    });
    it("T02: TenantGuard blocks cross-tenant selector without membership and attaches TenantContext when authorized", async () => {
        const txStub = {
            $executeRaw: async () => 1,
            organizationMembership: {
                findUnique: async (args) => {
                    const { organizationId, userId } = args.where.organizationId_userId;
                    if (organizationId === 100n && userId === 1n) {
                        return { role: "STAFF", status: "ACTIVE" };
                    }
                    return null;
                },
            },
            outletMembership: {
                findUnique: async (args) => {
                    const { outletId, userId } = args.where.outletId_userId;
                    if (outletId === 200n && userId === 1n) {
                        return { organizationId: 100n, status: "ACTIVE" };
                    }
                    return null;
                },
            },
        };
        const prismaStub = {
            $transaction: async (fn) => fn(txStub),
        };
        const guard = new tenant_guard_1.TenantGuard(prismaStub);
        // Cross-tenant attempt (Org 999 not owned by user 1)
        const crossTenantReq = {
            headers: { "x-organization-id": "999", "x-outlet-id": "200" },
            authUser: { userId: 1n, email: "staff@kalastock.id", sessionId: 10n },
        };
        await expect(guard.canActivate(createHttpContext(crossTenantReq))).rejects.toMatchObject({
            code: contracts_1.ERROR_CODES.TENANT_ACCESS_DENIED,
            statusCode: 403,
        });
        // Authorized tenant selector
        const validReq = {
            headers: { "x-organization-id": "100", "x-outlet-id": "200" },
            authUser: { userId: 1n, email: "staff@kalastock.id", sessionId: 10n },
        };
        await expect(guard.canActivate(createHttpContext(validReq))).resolves.toBe(true);
        expect(validReq.tenantContext?.organizationId).toBe(100n);
        expect(validReq.tenantContext?.outletId).toBe(200n);
        expect(validReq.tenantContext?.role).toBe("STAFF");
    });
    it("T36: PermissionsGuard enforces @RequirePermissions metadata against TenantContext", () => {
        const reflector = {
            getAllAndOverride: () => [permissions_1.PERMISSIONS.CORRECTION_APPROVE],
        };
        const guard = new permissions_guard_1.PermissionsGuard(reflector);
        const staffReq = {
            headers: {},
            tenantContext: {
                userId: 2n,
                organizationId: 100n,
                outletId: 200n,
                role: "STAFF",
                permissions: (0, permissions_1.getPermissionsForRole)("STAFF"),
            },
        };
        expect(() => guard.canActivate(createHttpContext(staffReq))).toThrow();
        const ownerReq = {
            headers: {},
            tenantContext: {
                userId: 1n,
                organizationId: 100n,
                outletId: 200n,
                role: "OWNER",
                permissions: (0, permissions_1.getPermissionsForRole)("OWNER"),
            },
        };
        expect(guard.canActivate(createHttpContext(ownerReq))).toBe(true);
    });
});
//# sourceMappingURL=ks004-guards-rbac.unit.spec.js.map