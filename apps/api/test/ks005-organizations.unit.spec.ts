import { ERROR_CODES } from "@kalastock/contracts";
import { getPermissionsForRole } from "../src/common/auth/permissions";
import type { PrismaService } from "../src/database/prisma.service";
import { OrganizationsService } from "../src/modules/organizations/organizations.service";

describe("KS-005 Unit 2: Organization Onboarding & Workspace Profile", () => {
  it("creates organization, sets transaction-local RLS context, then creates outlet and OWNER memberships atomically", async () => {
    const callOrder: string[] = [];

    const txStub = {
      organization: {
        create: async () => {
          callOrder.push("organization.create");
          return { id: 101n, name: "Kopi Kala", currency: "IDR", status: "ACTIVE" };
        },
      },
      $executeRaw: async () => {
        callOrder.push("set_config");
        return 1;
      },
      outlet: {
        create: async (args: { data: { organizationId: bigint; name: string } }) => {
          callOrder.push("outlet.create");
          expect(args.data.organizationId).toBe(101n);
          return { id: 202n, organizationId: 101n, name: args.data.name };
        },
      },
      organizationMembership: {
        create: async (args: { data: { organizationId: bigint; userId: bigint; role: string } }) => {
          callOrder.push("organizationMembership.create");
          expect(args.data.organizationId).toBe(101n);
          expect(args.data.userId).toBe(7n);
          expect(args.data.role).toBe("OWNER");
          return args.data;
        },
      },
      outletMembership: {
        create: async (args: { data: { organizationId: bigint; outletId: bigint; userId: bigint } }) => {
          callOrder.push("outletMembership.create");
          expect(args.data.organizationId).toBe(101n);
          expect(args.data.outletId).toBe(202n);
          expect(args.data.userId).toBe(7n);
          return args.data;
        },
      },
    };

    const prismaStub = {
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const service = new OrganizationsService(prismaStub);
    const result = await service.createOrganization(7n, {
      name: "Kopi Kala",
      outletName: "Outlet Sudirman",
      timezone: "Asia/Jakarta",
      currency: "IDR",
    });

    expect(result).toEqual({
      organizationId: "101",
      outletId: "202",
      role: "OWNER",
    });

    // Critical RLS invariant: set_config MUST happen after organization.create and BEFORE any tenant-scoped insert
    expect(callOrder[0]).toBe("organization.create");
    expect(callOrder[1]).toBe("set_config");
    expect(callOrder.slice(2)).toEqual([
      "outlet.create",
      "organizationMembership.create",
      "outletMembership.create",
    ]);
  });

  it("getWorkspace returns organization, outlet, role, and sorted permissions inside tenant RLS context", async () => {
    const txStub = {
      $executeRaw: async () => 1,
      organization: {
        findUnique: async () => ({
          id: 101n,
          name: "Kopi Kala",
          currency: "IDR",
          status: "ACTIVE",
        }),
      },
      outlet: {
        findUnique: async () => ({
          id: 202n,
          organizationId: 101n,
          name: "Outlet Sudirman",
          timezone: "Asia/Jakarta",
          status: "ACTIVE",
        }),
      },
    };

    const prismaStub = {
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const service = new OrganizationsService(prismaStub);
    const workspace = await service.getWorkspace({
      userId: 7n,
      organizationId: 101n,
      outletId: 202n,
      role: "STAFF",
      permissions: getPermissionsForRole("STAFF"),
    });

    expect(workspace.organization.id).toBe("101");
    expect(workspace.outlet.id).toBe("202");
    expect(workspace.role).toBe("STAFF");
    expect(workspace.permissions).not.toContain("cost.read");
    expect(workspace.permissions).toContain("inventory.read");
  });

  it("getWorkspace throws 404 NOT_FOUND when outlet does not belong to tenant organization", async () => {
    const txStub = {
      $executeRaw: async () => 1,
      organization: {
        findUnique: async () => ({ id: 101n, name: "Kopi Kala", currency: "IDR", status: "ACTIVE" }),
      },
      outlet: {
        findUnique: async () => null,
      },
    };

    const prismaStub = {
      $transaction: async <T>(fn: (tx: typeof txStub) => Promise<T>) => fn(txStub),
    } as unknown as PrismaService;

    const service = new OrganizationsService(prismaStub);
    await expect(
      service.getWorkspace({
        userId: 7n,
        organizationId: 101n,
        outletId: 999n,
        role: "OWNER",
        permissions: getPermissionsForRole("OWNER"),
      }),
    ).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND, statusCode: 404 });
  });
});
