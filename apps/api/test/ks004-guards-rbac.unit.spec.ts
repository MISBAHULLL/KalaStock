import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ERROR_CODES } from "@kalastock/contracts";
import { AuthGuard } from "../src/common/auth/auth.guard";
import {
  getPermissionsForRole,
  hasRequiredPermissions,
  PERMISSIONS,
  redactCostFields,
} from "../src/common/auth/permissions";
import { PermissionsGuard } from "../src/common/auth/permissions.guard";
import { TenantGuard } from "../src/common/auth/tenant.guard";
import type { AuthenticatedRequest } from "../src/common/auth/tenant-context.types";
import type { PrismaService } from "../src/database/prisma.service";
import { hashToken } from "../src/modules/auth/auth-crypto";

function createHttpContext(req: AuthenticatedRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => (() => undefined),
    getClass: () => class DummyController {},
  } as unknown as ExecutionContext;
}

describe("KS-004 Unit 3: AuthGuard, TenantGuard & Owner/Staff RBAC (T02, T36)", () => {
  it("T36: hasRequiredPermissions allows OWNER and blocks STAFF on cost/approval/team permissions", () => {
    const ownerPerms = getPermissionsForRole("OWNER");
    const staffPerms = getPermissionsForRole("STAFF");

    expect(hasRequiredPermissions(ownerPerms, [])).toBe(true);
    expect(
      hasRequiredPermissions(ownerPerms, [
        PERMISSIONS.COST_READ,
        PERMISSIONS.CORRECTION_APPROVE,
        PERMISSIONS.TEAM_MANAGE,
      ]),
    ).toBe(true);

    expect(hasRequiredPermissions(staffPerms, [PERMISSIONS.INVENTORY_READ])).toBe(true);
    expect(hasRequiredPermissions(staffPerms, [PERMISSIONS.COST_READ])).toBe(false);
    expect(hasRequiredPermissions(staffPerms, [PERMISSIONS.CORRECTION_APPROVE])).toBe(false);
    expect(hasRequiredPermissions(staffPerms, [PERMISSIONS.TEAM_MANAGE])).toBe(false);
    expect(
      hasRequiredPermissions(staffPerms, [PERMISSIONS.INVENTORY_READ, PERMISSIONS.COST_READ]),
    ).toBe(false);
  });

  it("T36: redactCostFields keeps financial fields for OWNER and completely omits them for STAFF", () => {
    const balanceRow = {
      itemId: "9",
      currentQty: "500.000000",
      avgUnitCost: "20.0000000000",
      signedBookValue: "10000.000000",
    };

    const ownerView = redactCostFields(balanceRow, getPermissionsForRole("OWNER"), [
      "avgUnitCost",
      "signedBookValue",
    ]);
    expect(ownerView).toEqual(balanceRow);
    expect(ownerView).not.toBe(balanceRow);

    const staffView = redactCostFields(balanceRow, getPermissionsForRole("STAFF"), [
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
    const validHash = hashToken(validRawToken);

    const prismaStub = {
      session: {
        findUnique: async (args: { where: { tokenHash: string } }) => {
          if (args.where.tokenHash !== validHash) return null;
          return {
            id: 10n,
            tokenHash: validHash,
            expiresAt: new Date(Date.now() + 60_000),
            revokedAt: null,
            user: { id: 1n, email: "owner@kalastock.id", status: "ACTIVE" },
          };
        },
      },
    } as unknown as PrismaService;

    const guard = new AuthGuard(prismaStub);

    await expect(
      guard.canActivate(createHttpContext({ headers: {} })),
    ).rejects.toMatchObject({ code: ERROR_CODES.UNAUTHENTICATED, statusCode: 401 });

    const req: AuthenticatedRequest = {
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
        findUnique: async (args: { where: { organizationId_userId: { organizationId: bigint; userId: bigint } } }) => {
          const { organizationId, userId } = args.where.organizationId_userId;
          if (organizationId === 100n && userId === 1n) {
            return { role: "STAFF", status: "ACTIVE" };
          }
          return null;
        },
      },
      outletMembership: {
        findUnique: async (args: { where: { outletId_userId: { outletId: bigint; userId: bigint } } }) => {
          const { outletId, userId } = args.where.outletId_userId;
          if (outletId === 200n && userId === 1n) {
            return { organizationId: 100n, status: "ACTIVE" };
          }
          return null;
        },
      },
    };

    const prismaStub = {
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const guard = new TenantGuard(prismaStub);

    // Cross-tenant attempt (Org 999 not owned by user 1)
    const crossTenantReq: AuthenticatedRequest = {
      headers: { "x-organization-id": "999", "x-outlet-id": "200" },
      authUser: { userId: 1n, email: "staff@kalastock.id", sessionId: 10n },
    };
    await expect(guard.canActivate(createHttpContext(crossTenantReq))).rejects.toMatchObject({
      code: ERROR_CODES.TENANT_ACCESS_DENIED,
      statusCode: 403,
    });

    // Authorized tenant selector
    const validReq: AuthenticatedRequest = {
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
      getAllAndOverride: () => [PERMISSIONS.CORRECTION_APPROVE],
    } as unknown as Reflector;

    const guard = new PermissionsGuard(reflector);

    const staffReq: AuthenticatedRequest = {
      headers: {},
      tenantContext: {
        userId: 2n,
        organizationId: 100n,
        outletId: 200n,
        role: "STAFF",
        permissions: getPermissionsForRole("STAFF"),
      },
    };
    expect(() => guard.canActivate(createHttpContext(staffReq))).toThrow();

    const ownerReq: AuthenticatedRequest = {
      headers: {},
      tenantContext: {
        userId: 1n,
        organizationId: 100n,
        outletId: 200n,
        role: "OWNER",
        permissions: getPermissionsForRole("OWNER"),
      },
    };
    expect(guard.canActivate(createHttpContext(ownerReq))).toBe(true);
  });
});
