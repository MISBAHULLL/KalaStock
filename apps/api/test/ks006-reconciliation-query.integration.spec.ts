import { PrismaClient } from "@prisma/client";
import { getPermissionsForRole } from "../src/common/auth/permissions";
import type { TenantContext } from "../src/common/auth/tenant-context.types";
import type { PrismaService } from "../src/database/prisma.service";
import { withTenantContext } from "../src/database/tenant-context";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import { InventoryDomainService } from "../src/modules/inventory/inventory-domain.service";
import { InventoryQueryService } from "../src/modules/inventory/inventory-query.service";
import { OrganizationsService } from "../src/modules/organizations/organizations.service";

const testDatabaseUrl =
  process.env["TEST_DATABASE_URL"] ??
  "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";

const migrationDatabaseUrl =
  process.env["MIGRATION_DATABASE_URL"] ??
  "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";

describe("KS-006 Unit 3: Ledger Reconciliation (T40) & Cost-Redacted Inventory Queries (T36)", () => {
  const appPrisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
  const migratorPrisma = new PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });

  const orgsService = new OrganizationsService(appPrisma as unknown as PrismaService);
  const catalogService = new CatalogService(appPrisma as unknown as PrismaService);
  const inventoryDomain = new InventoryDomainService(appPrisma as unknown as PrismaService);
  const inventoryQuery = new InventoryQueryService(appPrisma as unknown as PrismaService);

  let userId: bigint;
  let ownerTenant: TenantContext;
  let staffTenant: TenantContext;
  let milkItemId: bigint;

  beforeAll(async () => {
    const suffix = Date.now().toString();
    const user = await migratorPrisma.user.create({
      data: { email: `ks006u3-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
    });
    userId = user.id;

    const ws = await orgsService.createOrganization(userId, {
      name: "Kopi KS006 U3",
      outletName: "Outlet KS006 U3",
      timezone: "Asia/Jakarta",
      currency: "IDR",
    });

    ownerTenant = {
      userId,
      organizationId: BigInt(ws.organizationId),
      outletId: BigInt(ws.outletId),
      role: "OWNER",
      permissions: getPermissionsForRole("OWNER"),
    };
    staffTenant = {
      ...ownerTenant,
      role: "STAFF",
      permissions: getPermissionsForRole("STAFF"),
    };

    const milk = await catalogService.createItem(ownerTenant, {
      sku: "KS006U3-MILK",
      name: "Oat Milk",
      itemType: "RAW_MATERIAL",
      fulfillmentMode: "STOCKED",
      baseUnit: "ml",
    });
    milkItemId = BigInt(milk.id);

    await inventoryDomain.postMovements(ownerTenant, {
      operation: "PURCHASE_RECEIPT",
      idempotencyKey: "ks006u3-seed-1",
      effectiveAt: new Date("2026-12-06T11:00:00+07:00"),
      lines: [
        {
          itemId: milkItemId,
          direction: "IN",
          movementType: "PURCHASE_IN",
          qty: "1000",
          totalCost: "30000",
        },
      ],
    });
  });

  afterAll(async () => {
    await migratorPrisma.$executeRawUnsafe(
      "ALTER TABLE stock_movements DISABLE TRIGGER trg_stock_movements_immutable",
    );
    try {
      await migratorPrisma.outletItemStock.updateMany({
        where: { organizationId: ownerTenant.organizationId },
        data: { lastMovementId: null },
      });
      await migratorPrisma.stockMovement.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.inventoryTransaction.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.outletItemStock.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.item.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.outletMembership.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.organizationMembership.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.outlet.deleteMany({
        where: { organizationId: ownerTenant.organizationId },
      });
      await migratorPrisma.organization.deleteMany({
        where: { id: ownerTenant.organizationId },
      });
      await migratorPrisma.user.deleteMany({ where: { id: userId } });
    } finally {
      await migratorPrisma.$executeRawUnsafe(
        "ALTER TABLE stock_movements ENABLE TRIGGER trg_stock_movements_immutable",
      );
    }
    await appPrisma.$disconnect();
    await migratorPrisma.$disconnect();
  });

  it("T36: listBalances and listMovements include costs for OWNER and completely omit them for STAFF", async () => {
    const ownerBalances = await inventoryQuery.listBalances(ownerTenant);
    expect(ownerBalances.items).toHaveLength(1);
    expect(ownerBalances.items[0]!["avgUnitCost"]).toBe("30.0000000000");
    expect(ownerBalances.items[0]!["signedBookValue"]).toBe("30000.000000");

    const staffBalances = await inventoryQuery.listBalances(staffTenant);
    expect(staffBalances.items).toHaveLength(1);
    expect(staffBalances.items[0]!["currentQty"]).toBe("1000.000000");
    expect("avgUnitCost" in staffBalances.items[0]!).toBe(false);
    expect("signedBookValue" in staffBalances.items[0]!).toBe(false);
    expect("lastKnownCost" in staffBalances.items[0]!).toBe(false);

    const staffMovements = await inventoryQuery.listMovements(staffTenant, { itemId: milkItemId });
    expect(staffMovements.items).toHaveLength(1);
    expect("valueDelta" in staffMovements.items[0]!).toBe(false);
    expect("unitCostSnapshot" in staffMovements.items[0]!).toBe(false);
  });

  it("T40: reconcileOutletLedger reports consistent when matching, and flags mismatch WITHOUT silent auto-repair", async () => {
    const cleanReport = await inventoryQuery.reconcileOutletLedger(ownerTenant);
    expect(cleanReport.isConsistent).toBe(true);
    expect(cleanReport.discrepancies).toEqual([]);

    // Simulate external projection corruption directly via migrator role (bypassing InventoryDomainService)
    await migratorPrisma.outletItemStock.update({
      where: { outletId_itemId: { outletId: ownerTenant.outletId, itemId: milkItemId } },
      data: { currentQty: "1050.000000" },
    });

    const mismatchReport = await inventoryQuery.reconcileOutletLedger(ownerTenant);
    expect(mismatchReport.isConsistent).toBe(false);
    expect(mismatchReport.discrepancies).toHaveLength(1);
    expect(mismatchReport.discrepancies[0]).toEqual({
      itemId: milkItemId.toString(),
      projectedQty: "1050.000000",
      ledgerQty: "1000.000000",
      qtyDiff: "50.000000",
      projectedValue: "30000.000000",
      ledgerValue: "30000.000000",
      valueDiff: "0.000000",
    });

    // Verify reconciliation did NOT silently repair the balance or append any ledger row
    const afterCheck = await withTenantContext(appPrisma, ownerTenant.organizationId, async (tx) => {
      const bal = await tx.outletItemStock.findUnique({
        where: { outletId_itemId: { outletId: ownerTenant.outletId, itemId: milkItemId } },
      });
      const mvCount = await tx.stockMovement.count({ where: { itemId: milkItemId } });
      return { bal, mvCount };
    });

    expect(afterCheck.bal?.currentQty.toFixed(6)).toBe("1050.000000");
    expect(afterCheck.mvCount).toBe(1);
  });
});
